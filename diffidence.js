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

seq.loopCount = Infinity;
document.getElementById("play").onclick = async e => {
	await context.resume();
	//TODO: Parameterize this and also allow user selection (ultimately, this will
	//be hosted on gsarchive.net and so will be able to directly access all MIDI
	//files on that server)
	const MIDI_URL = "./pp16_17.kar";
	const midifile = await (await fetch(MIDI_URL)).arrayBuffer();
	seq.loadNewSongList([{binary: midifile}]);
	seq.play();
}
