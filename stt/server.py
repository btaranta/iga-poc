"""Local speech-to-text server. Audio stays in memory on this computer."""
import io
import wave
import numpy as np
import json
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent
MODEL = WhisperModel("small", device="cpu", compute_type="int8",
                     cpu_threads=6, num_workers=1,
                     download_root=str(ROOT / "models"), local_files_only=True)
HOST, PORT = "127.0.0.1", 8193

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, value):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self.send_json(200, {"ready": True, "model": "Whisper small"})
        else:
            self.send_json(404, {"error": "Nieznana ścieżka."})

    def do_POST(self):
        if self.path != "/transcribe":
            self.send_json(404, {"error": "Nieznana ścieżka."})
            return
        try:
            count = int(self.headers.get("Content-Length", "0"))
            if count < 44 or count > 2_000_000:
                self.send_json(400, {"error": "Nieprawidłowa długość nagrania."})
                return
            wav = self.rfile.read(count)
            if wav[:4] != b"RIFF" or wav[8:12] != b"WAVE":
                self.send_json(400, {"error": "Oczekiwano nagrania WAV."})
                return
            with wave.open(io.BytesIO(wav), "rb") as reader:
                if reader.getsampwidth() != 2:
                    raise ValueError("Oczekiwano 16-bitowego PCM.")
                rate = reader.getframerate()
                channels = reader.getnchannels()
                samples = np.frombuffer(reader.readframes(reader.getnframes()), dtype="<i2").astype(np.float32) / 32768
                if channels > 1:
                    samples = samples.reshape(-1, channels).mean(axis=1)
            if rate != 16000:
                count = max(1, round(len(samples)*16000/rate))
                samples = np.interp(np.arange(count)*rate/16000, np.arange(len(samples)), samples).astype(np.float32)
            segments, info = MODEL.transcribe(samples, language="pl",
                task="transcribe", beam_size=3, condition_on_previous_text=False,
                vad_filter=True, vad_parameters={"min_silence_duration_ms": 400},
                no_speech_threshold=0.6, temperature=0.0)
            text = " ".join(segment.text.strip() for segment in segments
                            if segment.no_speech_prob < 0.75).strip()
            self.send_json(200, {"text": text})
        except Exception as error:
            self.send_json(500, {"error": str(error)})

print(f"Whisper small ready: http://{HOST}:{PORT}", flush=True)
HTTPServer((HOST, PORT), Handler).serve_forever()

