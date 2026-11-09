/**
 * The phone's own voice inside the Android app. The app is a WebView (Capacitor shell, mobile/), and Android WebViews
 * have neither speechSynthesis nor SpeechRecognition, so the class uses the native plugins the shell ships with
 * (@capacitor-community/text-to-speech, @capacitor-community/speech-recognition). In a normal browser these are absent
 * and the browser's own speech is used. Free: everything runs on the phone.
 */
export interface NativeTts {
  speak(o: { text: string; lang?: string; rate?: number; pitch?: number; volume?: number; category?: string; voice?: number }): Promise<void>;
  stop(): Promise<void>;
  /** the phone's voices; `voice` in speak() is an index into this list */
  getSupportedVoices?(): Promise<{ voices: { name: string; lang: string; localService?: boolean; voiceURI?: string }[] }>;
}
export interface NativeStt {
  available(): Promise<{ available: boolean }>;
  checkPermissions(): Promise<{ speechRecognition: string }>;
  requestPermissions(): Promise<{ speechRecognition: string }>;
  start(o: { language?: string; maxResults?: number; partialResults?: boolean; popup?: boolean; prompt?: string }): Promise<{ matches?: string[] } | void>;
  stop(): Promise<void>;
  /** partialResults: true → live text as the student speaks (also the final result); listeningState: stopped at the end */
  addListener?(e: "partialResults", cb: (d: { matches?: string[] }) => void): Promise<{ remove(): Promise<void> }>;
  addListener?(e: "listeningState", cb: (d: { status: "started" | "stopped" }) => void): Promise<{ remove(): Promise<void> }>;
}
type CapWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { TextToSpeech?: NativeTts; SpeechRecognition?: NativeStt } } };

const plugins = () => {
  if (typeof window === "undefined") return null;
  const c = (window as CapWindow).Capacitor;
  return c?.isNativePlatform?.() ? (c.Plugins ?? null) : null;
};

export const nativeTts = (): NativeTts | null => plugins()?.TextToSpeech ?? null;
export const nativeStt = (): NativeStt | null => plugins()?.SpeechRecognition ?? null;
