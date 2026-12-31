"""Independent pulse and tonal-centre check. Usage: python crosscheck.py path/to/audio"""
import numpy as np,sys,subprocess
from scipy.signal import correlate,find_peaks
sr=12000
x=np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',sys.argv[1],'-ac','1','-ar',str(sr),'-f','f32le','-']),dtype='<f4')
def assess(x):
    bands=np.lib.stride_tricks.sliding_window_view(x,1024)[::120]
    spec=np.log1p(20*np.abs(np.fft.rfft(bands*np.hanning(1024))))
    onset=np.maximum(0,np.diff(spec,axis=0)).mean(1)
    o=onset-onset.mean()
    ac=correlate(o,o)[len(o)-1:]
    peaks=find_peaks(ac[:126])[0]
    bpm=sorted([(round(float(ac[i]/ac[0]),3),round(6000/int(i),1)) for i in peaks if i>=30],reverse=True)[:3]
    pc=np.zeros(12)
    for frame in np.lib.stride_tricks.sliding_window_view(x,8192)[::2048]:
        mag=abs(np.fft.rfft(frame*np.hanning(8192)))
        ix=find_peaks(mag)[0]
        ix=ix[(ix>43)&(ix<750)]
        midi=np.rint(69+12*np.log2(ix*sr/8192/440)).astype(int)
        np.add.at(pc,midi%12,mag[ix]**1.5)
    names='C C# D Eb E F F# G Ab A Bb B'.split()
    scores=[]
    for mode,template in [('major',[5,2,3.5,2,4.5,4,2,4.5,2,3.5,1.5,4]),('minor',[5,2,3.5,4.5,2,4,2,4.5,3.5,2,4,1.5])]:
        for i,n in enumerate(names):scores.append((round(float(np.corrcoef(pc,np.roll(template,i))[0,1]),3),n,mode))
    print(bpm,sorted(scores,reverse=True)[:3])
for part in np.array_split(x,4):assess(part)
assess(x)
