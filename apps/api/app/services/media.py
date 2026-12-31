"""Ghép video dọc 9:16 bằng FFmpeg."""

import shutil
import subprocess
import tempfile
import textwrap
import wave
from pathlib import Path

WIDTH, HEIGHT = 720, 1280


class MediaError(Exception):
    pass


def run_ffmpeg(args: list[str], cwd: Path) -> None:
    result = subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", *args],
        cwd=cwd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=600,
    )
    if result.returncode != 0:
        raise MediaError(f"FFmpeg lỗi: {result.stderr[-500:]}")


def audio_seconds(path: Path) -> float:
    with wave.open(str(path), "rb") as wav:
        return wav.getnframes() / wav.getframerate()


def timestamp(seconds: float) -> str:
    ms = round(seconds * 1000)
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    secs, ms = divmod(ms, 1000)
    return f"{hours:02}:{minutes:02}:{secs:02},{ms:03}"


def subtitle(text: str, seconds: float) -> str:
    """Chia lời thoại thành các đoạn tối đa 2 dòng, thời lượng theo số ký tự."""
    lines = textwrap.wrap(text, 28)
    chunks = ["\n".join(lines[i : i + 2]) for i in range(0, len(lines), 2)]
    total = sum(len(c) for c in chunks) or 1
    blocks, start = [], 0.0
    for number, chunk in enumerate(chunks, start=1):
        end = start + seconds * len(chunk) / total
        blocks.append(f"{number}\n{timestamp(start)} --> {timestamp(end)}\n{chunk}\n")
        start = end
    return "\n".join(blocks)


def render_scene(image: Path, audio: Path, text: str, output: Path) -> None:
    seconds = audio_seconds(audio) + 0.3
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        # Chạy trong thư mục tạm để filter subtitles không phải escape đường dẫn Windows
        (work / "sub.srt").write_text(subtitle(text, seconds), encoding="utf-8")
        shutil.copy(image, work / f"image{image.suffix}")
        filters = (
            f"scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=increase,"
            f"crop={WIDTH}:{HEIGHT},setsar=1,"
            "subtitles=sub.srt:force_style='Fontsize=12,Outline=2,MarginV=50'"
        )
        run_ffmpeg(
            [
                *["-loop", "1", "-framerate", "30", "-i", f"image{image.suffix}"],
                *["-i", str(audio.resolve())],
                *["-vf", filters, "-af", "apad", "-t", f"{seconds:.3f}"],
                *["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p"],
                *["-c:a", "aac", "-ar", "48000", "-ac", "2"],
                str(output.resolve()),
            ],
            work,
        )


def concat(clips: list[Path], output: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        listing = "".join(f"file '{c.resolve().as_posix()}'\n" for c in clips)
        (work / "list.txt").write_text(listing, encoding="utf-8")
        run_ffmpeg(
            ["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", str(output.resolve())],
            work,
        )
