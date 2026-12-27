// Build with the 64-bit .NET Framework compiler and System.Speech.dll.
// --listen and --session require a user click. --self-test never opens a microphone.
using System;
using System.Diagnostics;
using System.IO;
using System.Globalization;
using System.Text;
using System.Threading;
using System.Speech.AudioFormat;
using System.Speech.Recognition;
using System.Speech.Synthesis;

internal static class Dictate
{
    private const int LimitMs = 60000;

    private static int Error(string message)
    {
        Console.WriteLine("ERROR " + message);
        return 1;
    }

    private static SpeechRecognitionEngine EnglishRecognizer()
    {
        RecognizerInfo fallback = null;
        var local = CultureInfo.CurrentCulture;
        if (local.TwoLetterISOLanguageName != "en") local = CultureInfo.CurrentUICulture;
        foreach (RecognizerInfo info in SpeechRecognitionEngine.InstalledRecognizers())
        {
            if (info.Culture.TwoLetterISOLanguageName != "en") continue;
            if (info.Culture.Name == local.Name) return new SpeechRecognitionEngine(info);
            if (fallback == null || info.Culture.Name == "en-GB")
                fallback = info;
        }
        if (fallback != null) return new SpeechRecognitionEngine(fallback);
        // Some Windows environments expose the default local engine even when
        // System.Speech cannot enumerate installed recognisers.
        var engine = new SpeechRecognitionEngine();
        if (engine.RecognizerInfo.Culture.TwoLetterISOLanguageName == "en") return engine;
        engine.Dispose();
        return null;
    }

    private static void SetTestInput(SpeechRecognitionEngine engine, MemoryStream audio)
    {
        var format = new SpeechAudioFormatInfo(16000, AudioBitsPerSample.Sixteen,
                                              AudioChannel.Mono);
        using (var voice = new SpeechSynthesizer())
        {
            voice.SetOutputToAudioStream(audio, format);
            foreach (InstalledVoice installed in voice.GetInstalledVoices())
            {
                if (installed.Enabled && installed.VoiceInfo.Culture.Equals(engine.RecognizerInfo.Culture))
                {
                    voice.SelectVoice(installed.VoiceInfo.Name);
                    break;
                }
            }
            voice.Speak("The weather is sunny today.");
            voice.SetOutputToNull();
        }
        // Trailing silence lets the same continuous recogniser finalise a segment.
        audio.Write(new byte[32000], 0, 32000);
        audio.Position = 0;
        engine.SetInputToAudioStream(audio, format);
    }

    // Windows sends whole revised hypotheses, not individual word additions.
    // Serialise callbacks so a final phrase replaces exactly one live preview.
    private sealed class Transcript
    {
        private string pending = "";
        private readonly Stopwatch clock = Stopwatch.StartNew();
        private long lastLevel = -40;
        public bool Heard { get; private set; }

        private static string Line(string value)
        {
            return (value ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        }

        public void Level(int level)
        {
            long now = clock.ElapsedMilliseconds;
            if (now - lastLevel < 40) return;
            lastLevel = now;
            Console.WriteLine("LEVEL " + Math.Max(0, Math.Min(100, level)));
        }

        public void Preview(string value)
        {
            string words = Line(value);
            if (words.Length == 0 || pending == words) return;
            pending = words;
            Console.WriteLine("PARTIAL " + pending);
        }

        public void Final(string value)
        {
            string words = Line(value);
            if (words.Length == 0) return;
            pending = "";
            Heard = true;
            Console.WriteLine("TEXT " + words);
        }

        public void Reject(string value)
        {
            string words = pending.Length > 0 ? pending : Line(value);
            pending = "";
            // A rejected phrase must never turn into a second TEXT during STOP.
            if (words.Length > 0) Console.WriteLine("REVIEW " + words);
        }

        public void Finish()
        {
            // Stop is a user command, not a positive recognition result.
            // Keep unconfirmed words editable and prevent accidental auto-send.
            if (pending.Length > 0) Reject(pending);
        }
    }

    // The command reader lives for the helper lifetime. EOF from a closing
    // window ends both an active recording and an idle, detached recogniser.
    private sealed class Commands
    {
        public readonly AutoResetEvent Start = new AutoResetEvent(false);
        public readonly AutoResetEvent Stop = new AutoResetEvent(false);
        public readonly ManualResetEvent Closed = new ManualResetEvent(false);

        public void Read()
        {
            try
            {
                string command;
                while ((command = Console.ReadLine()) != null)
                {
                    if (command == "START") Start.Set();
                    else if (command == "STOP") Stop.Set();
                    else break;
                }
            }
            catch (IOException) { }
            finally { Closed.Set(); }
        }
    }

    private static int Run(bool test, bool reuse)
    {
        var commands = new Commands();
        if (!test)
        {
            var input = new Thread(commands.Read);
            input.IsBackground = true;
            input.Start();
        }
        var recognizer = EnglishRecognizer();
        if (recognizer == null)
            return Error("No English speech recogniser is installed. Add English speech in Windows language settings.");

        using (var audio = new MemoryStream())
        using (var engine = recognizer)
        using (var done = new ManualResetEvent(false))
        {
            // Keep the recogniser from learning from a draft or test sample.
            try { engine.UpdateRecognizerSetting("AdaptationOn", 0); }
            catch (ArgumentException) { } // Older engines may not offer this setting.
            // Only the best result is shown. Avoid computing extra alternatives.
            engine.MaxAlternates = 1;
            if (test) SetTestInput(engine, audio);
            try { engine.LoadGrammar(new DictationGrammar()); }
            catch (UnauthorizedAccessException)
            {
                return Error("Windows denied access to English dictation. Check your Windows speech permissions.");
            }
            // Short pauses can finish complete phrases. Leave more time for
            // ambiguous endings so a brief hesitation doesn't break a thought.
            engine.EndSilenceTimeout = TimeSpan.FromMilliseconds(250);
            engine.EndSilenceTimeoutAmbiguous = TimeSpan.FromMilliseconds(550);
            bool failed = false;
            // Windows delivers RecognizeCompleted after all phrase callbacks.
            var output = new Transcript();
            engine.AudioLevelUpdated += delegate(object sender, AudioLevelUpdatedEventArgs args)
            {
                lock (output) output.Level(args.AudioLevel);
            };
            engine.SpeechHypothesized += delegate(object sender, SpeechHypothesizedEventArgs args)
            {
                if (args.Result != null)
                    lock (output) output.Preview(args.Result.Text);
            };
            engine.SpeechRecognized += delegate(object sender, SpeechRecognizedEventArgs args)
            {
                lock (output)
                {
                    if (args.Result != null) output.Final(args.Result.Text);
                    else output.Reject("");
                }
            };
            engine.SpeechRecognitionRejected += delegate(object sender, SpeechRecognitionRejectedEventArgs args)
            {
                lock (output) output.Reject(args.Result == null ? "" : args.Result.Text);
            };
            engine.RecognizeCompleted += delegate(object sender, RecognizeCompletedEventArgs args)
            {
                failed = args.Error != null;
                done.Set();
            };

            while (true)
            {
                done.Reset();
                if (!test)
                {
                    // A quick Stop during cold startup must never open the mic.
                    if (commands.Closed.WaitOne(0) || commands.Stop.WaitOne(0)) return 0;
                    engine.SetInputToDefaultAudioDevice();
                }
                engine.RecognizeAsync(RecognizeMode.Multiple);
                Console.WriteLine("READY");
                int reason = WaitHandle.WaitAny(
                    new WaitHandle[] { done, commands.Stop, commands.Closed }, LimitMs);
                if (reason != 0)
                {
                    engine.RecognizeAsyncStop();
                    if (!done.WaitOne(1600))
                    {
                        engine.RecognizeAsyncCancel();
                        done.WaitOne(250);
                        return Error("Dictation could not finish the last phrase. Please check your draft.");
                    }
                }
                if (failed) return Error("Windows speech recognition stopped unexpectedly. Please try again.");
                // Keep only the loaded grammar warm. Release the device before
                // telling the UI that the recording is complete.
                if (!test) engine.SetInputToNull();
                lock (output)
                {
                    output.Finish();
                    if (test && !output.Heard) return Error("No words were recognised during the offline test.");
                }
                if (!reuse || reason != 1 || commands.Closed.WaitOne(0)) return 0;
                Console.WriteLine("IDLE");
                // The UI closes this pipe after 12 seconds. Bound lifetime even
                // if its event loop stops. START requires a new user click.
                if (WaitHandle.WaitAny(new WaitHandle[] { commands.Start, commands.Closed }, 20000) != 0)
                    return 0;
                output = new Transcript();
            }
        }
    }

    public static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        if (args.Length != 1 || (args[0] != "--listen" && args[0] != "--session" && args[0] != "--self-test"))
            return Error("Choose --listen, --session or --self-test.");
        bool test = args[0] == "--self-test";
        try { return Run(test, args[0] == "--session"); }
        catch (UnauthorizedAccessException)
        {
            return Error("Windows denied access to speech recognition. Check your speech permissions.");
        }
        catch (Exception)
        {
            return Error(test ? "Could not run the offline English speech test."
                              : "Could not start dictation. Check the microphone, permissions and English speech settings.");
        }
    }
}
