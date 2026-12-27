import { Sequencer, WorkletSynthesizer } from "spessasynth_lib";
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

document.getElementById("play").onclick = async e => {
	await context.resume();
	//TODO: Parameterize this and also allow user selection (ultimately, this will
	//be hosted on gsarchive.net and so will be able to directly access all MIDI
	//files on that server)
	const MIDI_URL = "./pp16_17.kar";
	const midifile = await (await fetch(MIDI_URL)).arrayBuffer();
	seq.loadNewSongList([{binary: midifile}]);
	seq.play();
	//TODO: Show karaoke where available
	seq.eventHandler.addEvent("songChange", "lyrics-avail", e => {
		let lyrics = "";
		const dec = new TextDecoder();
		for (let lyr of e.midiData.lyrics) lyrics += dec.decode(lyr.data).replace("\n", "\\n\n").replace("\r", "\\r\n");
		console.log("Lyrics available", lyrics);
	});
	seq.eventHandler.addEvent("textEvent", "lyrics-seen", e => {
		if (e.lyricsIndex >= 0) console.log("Lyrics seen", new TextDecoder().decode(e.event.data));
	});
	//TODO: Bidirectionally bind this to a progress bar of some sort (can also *set* seq.currentTime)
	/*setInterval(() => {
		console.log((seq.currentTime / seq.duration || 0) * 1000);
	}, 100);*/
	document.getElementById("play").onclick = e => seq.pause();
}
