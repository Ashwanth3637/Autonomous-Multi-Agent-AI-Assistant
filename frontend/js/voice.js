const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

export const voice = {
  isSupported: Boolean(SpeechRecognition),
  listening: false,
  speaking: false,
  muted: false,
  lang: "en-IN",
  error: "",

  speak(text, onStateChange) {
    if (this.muted || !("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = this.lang === "tanglish" ? "en-IN" : this.lang;
    utterance.lang = targetLang;

    if (this.lang === "ta-IN") {
      const tamilVoice = voices.find((v) => v.lang.toLowerCase().startsWith("ta"));
      if (!tamilVoice) {
        this.error = "Tamil speech synthesis voice is not installed in this browser/OS.";
        if (onStateChange) onStateChange();
        return;
      }
      utterance.voice = tamilVoice;
    } else {
      const engVoice = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (engVoice) utterance.voice = engVoice;
    }
    utterance.onstart = () => {
      this.speaking = true;
      if (onStateChange) onStateChange();
    };
    utterance.onend = () => {
      this.speaking = false;
      if (onStateChange) onStateChange();
    };
    utterance.onerror = () => {
      this.speaking = false;
      if (onStateChange) onStateChange();
    };
    window.speechSynthesis.speak(utterance);
  },

  stopSpeaking(onStateChange) {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.speaking = false;
    if (onStateChange) onStateChange();
  },

  toggleListening(onTranscript, onStateChange) {
    if (!this.isSupported) {
      this.error = "Speech recognition is not supported in this browser. Use text input.";
      onStateChange();
      return;
    }
    if (this.listening && recognition) {
      recognition.stop();
      this.listening = false;
      onStateChange();
      return;
    }
    recognition = new SpeechRecognition();
    recognition.lang = this.lang === "tanglish" ? "en-IN" : this.lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onstart = () => {
      this.listening = true;
      this.error = "";
      onStateChange();
    };
    recognition.onend = () => {
      this.listening = false;
      onStateChange();
    };
    recognition.onerror = (e) => {
      this.listening = false;
      this.error = e.error === "not-allowed"
        ? "Microphone permission denied. Please allow microphone access in browser settings."
        : `Microphone/Speech error: ${e.error}`;
      onStateChange();
    };
    recognition.onresult = (e) => {
      let transcript = "";
      for (let i = 0; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript;
      }
      onTranscript(transcript);
    };
    recognition.start();
  },
};
