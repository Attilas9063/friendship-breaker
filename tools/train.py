# 合併兩份 train.js 結果並往勝率高的方向走：python3 tools/train.py 輸出.json 步長 a.json b.json
import sys,json,math
out,lr=sys.argv[1],float(sys.argv[2]); R=[json.load(open(f)) for f in sys.argv[3:]]; K=R[0]['K']; n=sum(r['n'] for r in R); w=sum(r['win'] for r in R); m=w/n; sg=R[0]['SG']; b={}
g=[(sum(r['sum'][i] for r in R)-m*sum(r['s1'][i] for r in R))/n for i in range(len(K))]; se=.43/math.sqrt(n)
for i,k in enumerate(K): z=g[i]/se; b[k]=round(R[0]['base'][k]*math.exp(max(-.6,min(.6,lr*g[i]*sg/ .01*.1 if abs(z)>1 else 0))),3)
json.dump(b,open(out,'w')); print(f'{n} 局 平均勝率 {m*100:.1f}%',{k:(b[k],round(g[i]/se,1)) for i,k in enumerate(K)})
