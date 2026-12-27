"""Rebuild the two-star test reel using the same app renderer and FFmpeg."""
import base64
from pathlib import Path
import subprocess
import tempfile
from verify_support import d, js, root, shutdown, start, wait_for


def render(script, fps, dest):
    seconds = js('return '+(root/"checks"/script).read_text('utf8'))
    wait_for("window.demoSky.naturalWidth>0 && Object.values(StellarArt.bodies).every(b=>b.img.naturalWidth)")
    command = ['ffmpeg','-v','error','-y','-f','image2pipe','-framerate',str(fps),
        '-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libx264',
        '-preset','veryfast','-movflags','+faststart','-crf','17',str(dest)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
        for i in range(round(fps*seconds)):
            chapter, moods, jpeg = js(f'return frameDemo({i/fps})')
            process.stdin.write(base64.b64decode(jpeg))
        process.stdin.close()
        if process.wait(timeout=45):
            raise RuntimeError("Video encoding failed")
    print(script,js('return testMetrics()'))


def main():
    d('settings',settings={'bubbles':False})
    d('register',id='local',name='Test',status='working',task='Render an isolated example')
    output=root/'captures'
    output.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        base,extra=Path(folder)/'star.mp4',Path(folder)/'endings.mp4'
        try:
            start()
            render('demo.js',20,base)
            render('after_demo.js',15,extra)
        finally:
            shutdown()
        sequence=('[0:v]trim=end=18.9,setpts=PTS-STARTPTS[first];'
                  '[1:v]fps=20,setpts=PTS-STARTPTS[extra];'
                  '[0:v]trim=start=20.7,setpts=PTS-STARTPTS[last];'
                  '[first][extra][last]concat=n=3:v=1:a=0,fps=20[out]')
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(base),'-i',str(extra),
            '-filter_complex',sequence,'-map','[out]','-c:v','libx264','-an','-movflags',
            '+faststart','-crf','18','-preset','veryfast','-pix_fmt','yuv420p',
            str(output/'Astra-Interactions-1.6.2.mp4')],check=True)


if __name__=='__main__':
    main()
