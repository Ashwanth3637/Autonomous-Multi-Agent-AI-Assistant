import { useEffect, useRef, useState } from "react";

export function useSpeech(onTranscript) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const isSupported = Boolean(SpeechRecognition);
  const [listening, setListening] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef(null);

  useEffect(() => {
    if ("speechSynthesis" in window) {
      const loadVoices = () => {
        const list = window.speechSynthesis.getVoices();
        setVoices(list);
        if (list.length > 0 && !selectedVoice) {
          setSelectedVoice(list[0].name);
        }
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, [selectedVoice]);

  const startListening = () => {
    if (!isSupported) {
      setError("Speech recognition is not supported in this browser. Use text input instead.");
      return;
    }
    setError("");
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = (e) => {
      setListening(false);
      setError(`Microphone/Speech error: ${e.error}`);
    };
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      if (onTranscript) onTranscript(transcript);
    };
    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
    }
  };

  const speak = (text) => {
    if (muted || !("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    const match = voices.find((v) => v.name === selectedVoice);
    if (match) utterance.voice = match;
    window.speechSynthesis.speak(utterance);
  };

  return {
    isSupported,
    listening,
    muted,
    setMuted,
    rate,
    setRate,
    voices,
    selectedVoice,
    setSelectedVoice,
    error,
    startListening,
    stopListening,
    speak,
  };
}
