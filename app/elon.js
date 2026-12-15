// Elon (Muse) bridge + 100milionseek connections.
// Added in Abhijit's fork. Original Opensky by Saad Kamal, MIT license.
//
// Elon: the request (text + screenshot) goes to a small bridge Worker
// (see bridge/ in this repo). Elon reads it, decides, and replies with
// desktop steps or a text answer. OpenSky runs the steps locally at once.
// MilionSeek: free OpenAI-compatible API; the key is entered in Settings,
// never stored in code.
const ChatCompletions = require("./chat-completions");
const { ready, transcribe } = require("./local-services");

class WhisperChat extends ChatCompletions {
  static rate = 16000;
  constructor(...args) {
    super(...args);
    this.speech.pauseBlocks = 13;
  }
  voiceReady() {
    return ready("whisper", this.request);
  }
  transcribe(audio, signal) {
    return transcribe(audio, this.request, signal, this.language);
  }
}

class Elon extends WhisperChat {
  static label = "Elon (Muse)";
  static get endpoint() {
    return (
      process.env.OPENSKY_ELON_URL ||
      "https://elon.talonclip.com/v1/chat/completions"
    );
  }
}

class MilionSeek extends WhisperChat {
  static label = "100milionseek";
  static endpoint = "https://100milionseek.top/v1/chat/completions";
}

module.exports = { Elon, MilionSeek };
