import {lindt, replace_content, DOM, on, apply_fixes} from "https://rosuav.github.io/choc/factory.js";
const {BUTTON, DATALIST, DIV, H1, INPUT, LI, METER, OPTION, P, SPAN, STYLE, UL} = choc; //autoimport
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
//- Track activity. Currently, the bar is filled any time at least one note is playing. Should it show
//  something that fades over time? What if it is at zero volume? Do I need to check for a Note On with
//  velocity zero or is that already handled?
document.body.append(STYLE(`
.mute[data-muted="true"] {
	background: #faa;
}
.solo[data-soloed="true"] {
	background: #aff;
}
#twocol {
	display: flex;
	width: 100%;
	gap: 6px;
	padding-bottom: 10px;
}
#primary {
	flex-grow: 1;
}
#lyrics {
	background: aliceblue;
	max-height: 20em; /* TODO: Control max height from #primary */
	overflow-y: auto;
}
#lyrics p {
	margin: 0;
}
#lyrics .active {
	background: #bbf;
}
#songposition {
	width: 100%;
}
`));

const state = {
	playing: false,
	volume: 0.2,
};
synth.setSystemParameter("gain", state.volume ** 2);
function repaint() {
	replace_content("main", [
		H1(state.midi_title),
		INPUT({id: "songposition", type: "range", max: seq.duration, value: seq.currentTime, step: 0.01}),
		DIV({id: "twocol"}, [
			DIV({id: "primary"}, [
				UL(state.tracks.map((trk, idx) => LI({"data-trackidx": idx}, [
					//TODO: Unicode symbols for these two
					BUTTON({class: "mute", title: "Mute this channel", "data-muted": trk.active === "muted"}, "Mute"),
					BUTTON({class: "solo", title: "Quieten every channel but this", "data-soloed": trk.active === "solo"}, "Solo"),
					METER({max: 1, value: trk.playing}),
					" ", trk.track.name,
				]))),
				BUTTON({id: "play"}, "Play"),
				P(["Volume: ", INPUT({type: "range", id: "master-volume", value: state.volume * 100, min: 0, max: 100})]),
				P([
					"Tempo: ",
					INPUT({type: "range", id: "playback-rate", min: 0, max: 200, value: seq.playbackRate * 100, list: "playback-rates"}),
					DATALIST({id: "playback-rates"}, [
						OPTION({value: "0"}),
						OPTION({value: "25"}),
						OPTION({value: "50"}),
						OPTION({value: "75"}),
						OPTION({value: "90"}),
						OPTION({value: "100"}),
						OPTION({value: "110"}),
						OPTION({value: "125"}),
						OPTION({value: "150"}),
						OPTION({value: "200"}),
					]),
					" " + (seq.playbackRate * 100) + "% (" + Math.round(seq.currentTempo * seq.playbackRate) + " BPM)",
				]),
			]),
			DIV({id: "lyrics"}, state.lyric_lines.map(line => P([
				line.map(node => SPAN({class: node.active ? "active" : "", "data-idx": node.idx}, node.text)),
			]))),
		]),
	]);
}

//Show karaoke (where available)
seq.eventHandler.addEvent("songChange", "song-loaded", e => {
	const midi = state.midi = e.midiData;
	console.log("Song loaded", midi);
	const dec = new TextDecoder();
	state.midi_title = dec.decode(midi.binaryName);
	state.soloed = 0; //The number of tracks currently set to soloed. If 0, all non-muted tracks are at full volume.
	state.tracks = [];
	state.channel_map = { }; //Map a MIDI channel number to the last track that uses it. (Assumes there won't normally be conflicts.)
	for (let trk of midi.tracks) {
		//Note that some channels, even though they have a size, aren't actually
		//interesting. But we'll show them anyway. Any that DON'T have a size (eg
		//the tempo track) get hidden altogether, and are not counted in our indices.
		if (!trk.channels.size) continue;
		for (let c of trk.channels) state.channel_map[c] = state.tracks.length + 1; //Index into our track state array, one-based
		state.tracks.push({
			track: trk,
			active: "normal", //Or "muted", "solo"
			playing: 0, //Number of notes currently playing
		});
	}
	let cur_line = [];
	state.lyric_lines = [cur_line];
	state.lyrics = [];
	state.cur_lyric = -1;
	for (let lyridx = 0; lyridx < midi.lyrics.length; ++lyridx) {
		const text = dec.decode(midi.lyrics[lyridx].data);
		//Line breaks in MIDI Karaoke are specified with carriage return, newline, slash,
		//or backslash. (Technically those should mean different things - fresh line or
		//fresh paragraph - but we aren't doing that here.) It's unlikely one will be in
		//the middle of a lyric syllable, but since it may be at either end, the easiest
		//fix is to split on that and put part before and part after.
		const m = text.split(/[/\\\r\n]/);
		state.lyrics[lyridx] = {text: ""}; //If there's no lyrics to store for this node, put in a shim.
		for (let i = 0; i < m.length; ++i) {
			if (m[i] !== "") {
				const node = {text: m[i], idx: lyridx};
				cur_line.push(node);
				state.lyrics[lyridx] = node; //Not using push() so that, in the unlikely event that you have "foo/bar" in a lyric node, it doesn't mess up the indexing
			}
			if (i) state.lyric_lines.push(cur_line = []);
		}
	}
	repaint();
});

seq.eventHandler.addEvent("textEvent", "lyrics-seen", e => {
	if (e.lyricsIndex >= 0) {
		while (e.lyricsIndex < state.cur_lyric)
			state.lyrics[--state.cur_lyric].active = false;
		while (e.lyricsIndex > state.cur_lyric)
			state.lyrics[++state.cur_lyric].active = true;
		repaint();
		//Not using DOM() in case there are multiple generated from the same index
		const elem = document.querySelector('#lyrics [data-idx="' + e.lyricsIndex + '"]');
		//I'm not 100% happy with this - it always keeps the single current line in the middle.
		//I'd rather something that showed a minimum of 1-2 lines below the current one, and
		//only scrolled when that was encroached on.
		if (elem) elem.scrollIntoView({block: "center"});
	}
});

function playing(channel, dir) {
	const c = state.channel_map[channel];
	if (!c) return; //Channel unknown
	state.tracks[c-1].playing += dir;
	DOM('[data-trackidx="' + (c-1) + '"] meter').value = state.tracks[c-1].playing;
}
synth.eventHandler.addEvent("noteOn", "now-playing", e => playing(e.channel, 1));
synth.eventHandler.addEvent("noteOff", "not-playing", e => playing(e.channel, -1));
synth.eventHandler.addEvent("stopAll", "silence", () => {
	for (let t of state.tracks) t.playing = 0;
	document.querySelectorAll("[data-trackidx] meter").forEach(m => m.value = 0);
});

//TODO: Support multiple files somehow, and offer a playlist
//When moving to another song, reset the display fully
//TODO: Allow the URL to specify a zip file which it will play all the contents of.
const MIDI_URL = location.hash.slice(1);
if (MIDI_URL !== "") {
	replace_content("main", "Loading MIDI file, please wait...");
	const midifile = await (await fetch(MIDI_URL)).arrayBuffer();
	switch (new DataView(midifile).getUint32(0)) {
		case 0x504b0304: //'PK\3\4'
			replace_content("main", "ZIP file loaded, not currently supported (TODO)");
			break;
		case 0x4d546864: //'MThd'
			seq.loadNewSongList([{binary: midifile}]);
			break;
		default:
			replace_content("main", "Invalid file format, check the URL");
	}
} else {
	replace_content("main", "No MIDI file selected (TODO: offer a file picker)");
}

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

on("click", "#play", e => {
	context.resume();
	state.playing = !state.playing;
	if (state.playing) {
		seq.play();
		state.timer = setInterval(() => DOM("#songposition").value = seq.currentTime, 100);
	}
	else {
		seq.pause();
		clearInterval(state.timer);
	}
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
function pos(e) {
	seq.currentTime = e.match.value;
}
on("change", "#songposition", pos);
on("input", "#songposition", pos);
function rate(e) {
	seq.playbackRate = e.match.value / 100;
	repaint();
}
on("change", "#playback-rate", rate);
on("input", "#playback-rate", rate);
