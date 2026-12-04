import json,struct,sys
import numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def islands(path):
    b=open(path,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bin_=b[20+n+8:]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; off=bv.get('byteOffset',0)+a.get('byteOffset',0)
        dt=np.dtype(CT[a['componentType']]); nc=NC[a['type']]; stride=bv.get('byteStride',dt.itemsize*nc)
        raw=np.frombuffer(bin_,dtype=np.uint8,count=stride*(a['count']-1)+dt.itemsize*nc,offset=off)
        out=np.lib.stride_tricks.as_strided(raw,(a['count'],dt.itemsize*nc),(stride,1)).copy().view(dt).reshape(a['count'],nc)
        return out
    total=0
    for me in j['meshes']:
        for pr in me['primitives']:
            if pr.get('mode',4)!=4: continue
            pos=acc(pr['attributes']['POSITION'])
            # merge by position so seams between UV/normal splits do not count
            _,inv=np.unique(np.round(pos.astype(np.float64),5),axis=0,return_inverse=True); inv=inv.ravel()
            idx=acc(pr['indices']).ravel() if 'indices' in pr else np.arange(len(pos))
            idx=inv[idx]; par=np.arange(inv.max()+1)
            def f(x):
                while par[x]!=x: par[x]=par[par[x]]; x=par[x]
                return x
            for t in range(0,len(idx)-len(idx)%3,3):
                a,b_,c=f(idx[t]),f(idx[t+1]),f(idx[t+2]); par[b_]=a; par[c]=a
            used=np.unique(idx); total+=len({f(u) for u in used})
    return total
if __name__=='__main__':
    for p in sys.argv[1:]: print(p.split('/')[-1], islands(p))
