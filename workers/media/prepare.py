"""Prepare a local playback copy without changing the source. Python 3 + FFmpeg."""
import argparse, json, subprocess, tempfile, shutil
from pathlib import Path

def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=1800).stdout

def prepare(source, output):
    source, output = source.resolve(), output.resolve()
    if not source.is_file(): raise ValueError('Source file not found')
    if output.exists(): raise ValueError('Output folder already exists; choose a new folder')
    if not output.parent.is_dir(): raise ValueError('Output parent folder does not exist')
    info = json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',str(source)))
    video = next((s for s in info['streams'] if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic')), None)
    audio = next((s for s in info['streams'] if s['codec_type']=='audio'), None)
    if not (video or audio): raise ValueError('No playable stream')
    with tempfile.TemporaryDirectory(dir=output.parent) as folder:
        stage=Path(folder)/'result'; stage.mkdir()
        target=stage/('playback.mp4' if video else 'playback.mp3')
        base=['ffmpeg','-nostdin','-v','error','-i',str(source)]
        if video:
            run(*base,'-map',f"0:{video['index']}",'-map','0:a:0?','-vf',"scale='min(1280,iw)':-2",'-c:v','libx264','-pix_fmt','yuv420p','-crf','25','-preset','fast','-c:a','aac','-b:a','96k','-movflags','+faststart',str(target))
            run(*base,'-map',f"0:{video['index']}",'-frames:v','1','-vf',"scale='min(640,iw)':-2",str(stage/'thumbnail.jpg'))
        else: run(*base,'-map','0:a:0','-vn','-c:a','libmp3lame','-b:a','96k',str(target))
        result=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',str(target)))
        meta={'original_name':source.name,'original_bytes':source.stat().st_size,'playback_bytes':target.stat().st_size,'duration_seconds':float(result['format']['duration']),'fits_50mb':target.stat().st_size<=50000000,'streams':[{k:s[k] for k in ('codec_type','codec_name','width','height') if k in s} for s in result['streams']]}
        (stage/'metadata.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
        shutil.move(str(stage),str(output))
    print(json.dumps(meta,ensure_ascii=False))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('output',type=Path);a=p.parse_args();prepare(a.source,a.output)
