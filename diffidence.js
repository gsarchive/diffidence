import {lindt, replace_content, DOM, on} from "https://rosuav.github.io/choc/factory.js";
const {BUTTON, H1, LI, UL} = choc; //autoimport
import {Sequencer, WorkletSynthesizer} from "spessasynth_lib";
//Should I vendor the soundfont??
const SOUNDFONT_URL = "https://spessasus.github.io/SpessaSynth/soundfonts/GeneralUserGS.sf3";
const soundfont = await (await fetch(SOUNDFONT_URL)).arrayBuffer();
const context = new AudioContext();
await context.audioWorklet.addModule("./node_modules/spessasynth_lib/dist/spessasynth_processor.min.js");
const synth = new WorkletSynthesizer(context);
synth.connect(context.destination);
await synth.soundBankManager.addSoundBank(soundfont, "main");
const seq = new Sequencer(synth);
window.seq = seq; window.synth = synth;
//TODO: Make a volume control
synth.setSystemParameter("gain", 0.02);
//TODO: Channel display.
//- Mute: synth.midiChannels[n].setSystemParameter("gain", 0)
//- Solo: If anything is solo'd, set gain of all non-solo'd channels to 0.25 (workshop that figure)
//- Show track identifier, using the name from the track data if available
//- Show when track is active
//- Show patch?
//TODO: seq.playbackRate

replace_content("main", "Loading MIDI file, please wait...");

//TODO: Show karaoke (where available)
seq.eventHandler.addEvent("songChange", "song-loaded", e => {
	const midi = e.midiData;
	let lyrics = "";
	const dec = new TextDecoder();
	for (let lyr of midi.lyrics) lyrics += dec.decode(lyr.data).replace("\n", "\\n\n").replace("\r", "\\r\n");
	//console.log("Lyrics available", lyrics);
	console.log("Song loaded", midi);
	replace_content("main", [
		H1(dec.decode(midi.binaryName)),
		//Note that some channels, even though they have a size, aren't actually
		//interesting. But we'll show them anyway.
		UL(midi.tracks.map((trk, idx) => trk.channels.size && LI({"data-trackidx": idx}, [
			trk.name,
			//TODO: Unicode symbols for these two
			BUTTON({class: "mute", title: "Mute this channel"}, "Mute"),
			BUTTON({class: "solo", title: "Quieten every channel but this"}, "Solo"),
		]))),
		BUTTON({id: "play"}, "Play"),
	]);
});
seq.eventHandler.addEvent("textEvent", "lyrics-seen", e => {
	//if (e.lyricsIndex >= 0) console.log("Lyrics seen", new TextDecoder().decode(e.event.data));
});

//TODO: Parameterize this and also allow user selection
const MIDI_URL = "https://gsarchive.net/pirates/web_op/kar/pp16_17.kar";
const midifile = await (await fetch(MIDI_URL)).arrayBuffer();
seq.loadNewSongList([{binary: midifile}]);

//TODO: Bidirectionally bind this to a progress bar of some sort (can also *set* seq.currentTime)
/*setInterval(() => {
	console.log((seq.currentTime / seq.duration || 0) * 1000);
}, 100);*/
let playing = false;
on("click", "#play", e => {
	context.resume();
	playing = !playing;
	if (playing) seq.play(); else seq.pause();
});
