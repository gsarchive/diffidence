import {lindt, replace_content, DOM, on, apply_fixes} from "https://rosuav.github.io/choc/factory.js";
const {BUTTON, H1, INPUT, LI, P, STYLE, UL} = choc; //autoimport
apply_fixes({close_selector: ".dialog_cancel,.dialog_close", click_outside: "formless", methods: 1}); //Dunno if we'll be using dialogs but it's entirely likely
import {Sequencer, WorkletSynthesizer} from "spessasynth_lib";
//Should I vendor the soundfont??
const SOUNDFONT_URL = "https://spessasus.github.io/SpessaSynth/soundfonts/GeneralUserGS.sf3";
const SOLO_BACKGROUND = 0.25; //The gain set on all non-soloed channels when at least one is soloed
const soundfont = await (await fetch(SOUNDFONT_URL)).arrayBuffer();
const context = new AudioContext();
await context.audioWorklet.addModule("./node_modules/spessasynth_lib/dist/spessasynth_processor.min.js");
const synth = new WorkletSynthesizer(context);
synth.connect(context.destination);
await synth.soundBankManager.addSoundBank(soundfont, "main");
const seq = new Sequencer(synth);
window.seq = seq; window.synth = synth;
//TODO: Expand channel display
//- Show track identifier of some sort even if there's no name in the track data
//- Show when track is active
//TODO: seq.playbackRate
document.body.append(STYLE(`
.mute[data-muted="true"] {
	background: #faa;
}
.solo[data-soloed="true"] {
	background: #aff;
}
`));

const state = {
	playing: false,
	volume: 0.2,
};
synth.setSystemParameter("gain", state.volume ** 2);
replace_content("main", "Loading MIDI file, please wait...");
function repaint() {
	replace_content("main", [
		H1(state.midi_title),
		UL(state.tracks.map((trk, idx) => LI({"data-trackidx": idx}, [
			//TODO: Unicode symbols for these two
			BUTTON({class: "mute", title: "Mute this channel", "data-muted": trk.active === "muted"}, "Mute"),
			BUTTON({class: "solo", title: "Quieten every channel but this", "data-soloed": trk.active === "solo"}, "Solo"),
			" ", trk.track.name,
		]))),
		BUTTON({id: "play"}, "Play"),
		P(["Volume: ", INPUT({type: "range", id: "master-volume", value: state.volume * 100, min: 0, max: 100})]),
	]);
}

//TODO: Show karaoke (where available)
seq.eventHandler.addEvent("songChange", "song-loaded", e => {
	const midi = state.midi = e.midiData;
	let lyrics = "";
	const dec = new TextDecoder();
	for (let lyr of midi.lyrics) lyrics += dec.decode(lyr.data).replace("\n", "\\n\n").replace("\r", "\\r\n");
	//console.log("Lyrics available", lyrics);
	console.log("Song loaded", midi);
	state.midi_title = dec.decode(midi.binaryName);
	state.soloed = 0; //The number of tracks currently set to soloed. If 0, all non-muted tracks are at full volume.
	state.tracks = [];
	for (let trk of midi.tracks) {
		//Note that some channels, even though they have a size, aren't actually
		//interesting. But we'll show them anyway. Any that DON'T have a size (eg
		//the tempo track) get hidden altogether, and are not counted in our indices.
		if (!trk.channels.size) continue;
		state.tracks.push({
			track: trk,
			active: "normal", //Or "muted", "solo"
		});
	}
	repaint();
});

seq.eventHandler.addEvent("textEvent", "lyrics-seen", e => {
	//if (e.lyricsIndex >= 0) console.log("Lyrics seen", new TextDecoder().decode(e.event.data));
});

//TODO: Parameterize this and also allow user selection
const MIDI_URL = "https://gsarchive.net/pirates/web_op/kar/pp16_17.kar";
const midifile = await (await fetch(MIDI_URL)).arrayBuffer();
seq.loadNewSongList([{binary: midifile}]);

function set_channel_gain(t, was_solo) {
	if (!was_solo !== !state.soloed) {
		//Solo state has been changed. Update ALL channels.
		for (let t of state.tracks) set_channel_gain(t, state.soloed);
		return;
	}
	const gain =
		t.active === "muted" ? 0 //Muted this channel? Then it's muted.
		: t.active === "solo" ? 1 //Soloed this channel? Then it's full.
		: state.soloed ? SOLO_BACKGROUND //Soloed some other channel but not this? Reduced volume.
		: 1; //Otherwise it's played normally.
	for (let c of t.track.channels) {
		synth.midiChannels[c].setSystemParameter("gain", gain);
	}
}

//TODO: Bidirectionally bind this to a progress bar of some sort (can also *set* seq.currentTime)
/*setInterval(() => {
	console.log((seq.currentTime / seq.duration || 0) * 1000);
}, 100);*/
on("click", "#play", e => {
	context.resume();
	state.playing = !state.playing;
	if (state.playing) seq.play(); else seq.pause();
});

on("click", ".mute", e => {
	const t = state.tracks[e.match.closest_data("trackidx")];
	const was_solo = state.soloed;
	if (t.active === "solo") --state.soloed;
	t.active = t.active === "muted" ? "normal" : "muted";
	set_channel_gain(t, was_solo);
	repaint();
});

on("click", ".solo", e => {
	const t = state.tracks[e.match.closest_data("trackidx")];
	const was_solo = state.soloed;
	if (t.active === "solo") {--state.soloed; t.active = "normal";}
	else {++state.soloed; t.active = "solo";}
	set_channel_gain(t, was_solo);
	repaint();
});

function vol(e) {
	state.volume = +e.match.value / 100;
	synth.setSystemParameter("gain", state.volume ** 2);
}
on("change", "#master-volume", vol);
on("input", "#master-volume", vol);
