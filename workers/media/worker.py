"""Trusted standalone worker. No dependencies beyond Python 3 and FFmpeg/ffprobe."""
import argparse, getpass, json, os, subprocess, tempfile, time, urllib.request, urllib.error, urllib.parse
from pathlib import Path
LIMIT=50_000_000

def ff(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=1800).stdout

def probe(path):
    return json.loads(ff('ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)))

def convert(source, folder, mime):
    info=probe(source); duration=float(info['format']['duration'])
    if not 0<duration<86400: raise ValueError('Invalid duration')
    video=mime.startswith('video/'); streams=info['streams']
    base=['ffmpeg','-nostdin','-v','error','-threads','2','-i',str(source)]
    budget=int(LIMIT*8*.90/duration/1000)
    if video:
        stream=next((s for s in streams if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic')),None)
        if not stream: raise ValueError('No video stream')
        bitrate=min(480,budget-64)
        if bitrate<100: raise ValueError('Video too long for current storage limit; split it into parts')
        edge=480 if bitrate>=300 else 360
        out=folder/'playback.mp4'
        ff(*base,'-map',f"0:{stream['index']}",'-map','0:a:0?','-vf',f"scale='min(if(gte(iw,ih),{edge}*16/9,{edge}),iw)':'min(if(gte(iw,ih),{edge},{edge}*16/9),ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=25",'-c:v','libx264','-threads','2','-preset','fast','-pix_fmt','yuv420p','-b:v',f'{bitrate}k','-maxrate',f'{bitrate}k','-bufsize',f'{bitrate*2}k','-g','50','-c:a','aac','-ac','1','-b:a','64k','-movflags','+faststart',str(out))
        poster=folder/'poster.jpg'; ff('ffmpeg','-nostdin','-v','error','-i',str(out),'-frames:v','1','-q:v','4',str(poster))
    else:
        if not any(s['codec_type']=='audio' for s in streams): raise ValueError('No audio stream')
        rate=min(64,budget)
        if rate<32: raise ValueError('Audio too long for current storage limit; split it into parts')
        out=folder/'playback.mp3'; poster=None
        ff(*base,'-map','0:a:0','-vn','-c:a','libmp3lame','-ac','1','-b:a',f'{rate}k',str(out))
    result=probe(out); v=next((s for s in result['streams'] if s['codec_type']=='video'),{})
    if not 0<out.stat().st_size<=LIMIT: raise ValueError('Encoded file exceeds storage limit')
    return out,poster,{'p_duration':float(result['format']['duration']),'p_width':v.get('width'),'p_height':v.get('height')}

class API:
    def __init__(self):
        self.url=os.environ['ATHARI_SUPABASE_URL'].rstrip('/')
        parsed=urllib.parse.urlparse(self.url)
        if parsed.scheme!='https' or not parsed.hostname or not parsed.hostname.endswith('.supabase.co') or parsed.path: raise ValueError('Use the HTTPS Supabase project URL')
        self.key=os.environ.get('ATHARI_SERVICE_ROLE_KEY') or getpass.getpass('Legacy service_role key (hidden): ')
        if not self.key.startswith('eyJ'): raise ValueError('Use the legacy service_role JWT, not the public or new secret key')
    def request(self,path,method='GET',data=None,mime='application/json'):
        headers={'apikey':self.key,'Authorization':'Bearer '+self.key,'Content-Type':mime}
        req=urllib.request.Request(self.url+path,data=data,headers=headers,method=method)
        with urllib.request.urlopen(req,timeout=120) as r:
            result=r.read(LIMIT+1)
            if len(result)>LIMIT: raise ValueError('File exceeds storage limit')
            return result
    def rpc(self,name,params):
        raw=self.request('/rest/v1/rpc/'+name,'POST',json.dumps(params).encode())
        return json.loads(raw) if raw else None
    def download(self,bucket,path):
        return self.request('/storage/v1/object/authenticated/'+urllib.parse.quote(bucket+'/'+path,safe='/'))
    def upload(self,path,file,mime):
        self.request('/storage/v1/object/athari-playback/'+urllib.parse.quote(path,safe='/'),'POST',file.read_bytes(),mime)

def process(api,job):
    params={'p_job':job['job_id'],'p_token':job['token']}
    try:
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp); source=folder/'source'; source.write_bytes(api.download(job['bucket'],job['object_path']))
            out,poster,meta=convert(source,folder,job['mime_type']); prefix=job['asset_id']+'/'+job['token']
            api.upload(prefix+out.suffix,out,'video/mp4' if poster else 'audio/mpeg')
            if poster: api.upload(prefix+'.jpg',poster,'image/jpeg')
            api.rpc('media_finish_job',{**params,'p_error':None,**meta})
        print('READY',job['asset_id'],flush=True)
    except Exception as e:
        # Never log credentials, URLs, or response bodies.
        reason=str(e) if isinstance(e,ValueError) else f'{type(e).__name__}: media processing or storage failed'
        print('FAILED',job['asset_id'],reason,flush=True)
        try: api.rpc('media_finish_job',{**params,'p_error':reason})
        except Exception: print('Could not update job; lease will expire',flush=True)

def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--once',action='store_true'); args=parser.parse_args(); api=API()
    print('Athari media worker running',flush=True)
    while True:
        try:
            jobs=api.rpc('media_claim_job',{}) or []
            if jobs: process(api,jobs[0])
            elif args.once: return
            else: time.sleep(5)
        except (urllib.error.URLError,TimeoutError):
            print('Connection or RPC failed; verify migration and key',flush=True)
            if args.once: raise SystemExit(1)
            time.sleep(15)
        if args.once: return
if __name__=='__main__': main()
