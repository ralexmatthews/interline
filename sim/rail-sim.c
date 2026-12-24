// Interline simulator. Regions are ordered so the first 2*n are in play for n players; city i is in region i/6.
// Build: gcc -O3 -o sim rail-sim.c -lm      Defaults are the tuned rules.
// Run:   ./sim n=4 games=1000             random mix of bot styles
//        ./sim n=4 games=1000 mode=goober  one goober at every table
//        ./sim n=2 games=1 trace=1 rng=5   print one whole game, move by move
// Change any rule on the command line, e.g. ./sim n=4 grant=400 train=3000 regpt=8 (names are in pars[])
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include "rail-map.h"
#define REG(c) ((c)/6)
#define INF 1e9f
#define MAXP 6
enum{BAL,COMPACT,SPRAWL,HAUL,LOCAL,GOOBER,NT};
static const char*TN[]={"Balanced","Compact","Sprawler","Long hauler","Local looper","Goober"};
// ---- tunable rules
static double seedcash=2000,trackc=200,shortp=100,longp=200,longmin=5,toll=100,sp1=1000,sp2=2000,slotc=750,trainc=3500,crewc=1000,ppd=250,regpt=5,cap_round=20,localshare=.75,market=6,settle=4,s0=5,s1_=7,s2_=10,lastturn=1,slots0=2,fixedend=0,grant=300,seat=0,refuse=1,eq=1;
typedef struct{const char*k;double*v;}Par;
static Par pars[]={{"seed",&seedcash},{"track",&trackc},{"short",&shortp},{"long",&longp},{"longmin",&longmin},{"toll",&toll},{"sp1",&sp1},{"sp2",&sp2},{"slot",&slotc},{"train",&trainc},{"crew",&crewc},{"ppd",&ppd},{"regpt",&regpt},{"cap",&cap_round},{"local",&localshare},{"market",&market},{"settle",&settle},{"lastturn",&lastturn},{"fixedend",&fixedend},{"grant",&grant},{"seat",&seat},{"refuse",&refuse},{"eq",&eq},{0,0}};
static uint64_t S;static inline uint32_t rnd(){S^=S<<13;S^=S>>7;S^=S<<17;return S>>32;}
static inline int ri(int n){return rnd()%n;}static inline double rf(){return rnd()/4294967296.0;}
typedef struct{int o,d,pay,sp;}Tk;
typedef struct{int city,edge,rem,speed,nslot,nt,lasttgt;Tk t[4];}Train;
typedef struct{int type,home,nt,crew;double cash;Train tr[2];uint8_t net[NC];int force;// forced upgrade experiment
 // stats
 double inGrant,inTk,inLong,inToll,paidToll,spTrack,spUp;int nTk,nTrk,idle,wagon,b7,b10,bslot,btrain,bcrew,turns,rtrain;double y;}Pl;
static int n,nc,nr,adjn[NC],adjE[NC][10],own[NE],ver;static uint8_t railed[NC];static int base[NC][NC];
static Pl P[MAXP];static Tk M[NR][10];static int finalR;static int rnd_no,trig,trigby,lastleft;
// path tables for the current player
static float T_[NC][NC],V_[NC][NC],C_[NC][NC];static int16_t F_[NC][NC];static uint8_t have[NC];static int pv=-1,pp=-1,pr=-1,pn=0;static double pbf,ptv;static int noBuild,desp;
static int inplay(int e){return EA[e]<nc&&EB[e]<nc;}
static void setup_graph(){for(int c=0;c<nc;c++)adjn[c]=0;for(int e=0;e<NE;e++)if(inplay(e)){adjE[EA[e]][adjn[EA[e]]++]=e;adjE[EB[e]][adjn[EB[e]]++]=e;}
 for(int a=0;a<nc;a++)for(int b=0;b<nc;b++)base[a][b]=a==b?0:999;
 for(int e=0;e<NE;e++)if(inplay(e))base[EA[e]][EB[e]]=base[EB[e]][EA[e]]=ES[e];
 for(int k=0;k<nc;k++)for(int a=0;a<nc;a++)for(int b=0;b<nc;b++)if(base[a][k]+base[k][b]<base[a][b])base[a][b]=base[a][k]+base[k][b];}
static Tk draw(int r){Tk t;for(;;){int k=ri(8);t.o=r*6+(k<6?k:0);
  if(rf()<localshare)t.d=r*6+ri(6);else{int q=ri(nr);if(q==r)continue;k=ri(8);t.d=q*6+(k<6?k:0);}
  if(t.o!=t.d)break;}
 t.sp=base[t.o][t.d];t.pay=t.sp*(t.sp>=longmin?longp:shortp);return t;}
static int expEnd(){return fixedend?(int)fixedend:(int[]){0,0,12,13,15,16,17}[n];}
static int remain(){if(trig)return eq?finalR-rnd_no+1:1;if(fixedend)return fixedend-rnd_no+1;int r=expEnd()-rnd_no+1;int c=cap_round-rnd_no+1;if(r<3)r=3;return r<c?r:c;}
static double asset(int ty){return (double[]){.55,.35,.75,.6,.4,.5}[ty];}
static void dij(int p,int s){float d[NC];uint8_t done[NC]={0};Pl*q=&P[p];for(int i=0;i<nc;i++){d[i]=INF;F_[s][i]=-1;}
 d[s]=0;T_[s][s]=V_[s][s]=C_[s][s]=0;double wait=q->tr[0].speed*.35/(q->crew+1);
 for(int it=0;it<nc;it++){int u=-1;float b=INF;for(int i=0;i<nc;i++)if(!done[i]&&d[i]<b){b=d[i];u=i;}if(u<0)break;done[u]=1;
  for(int k=0;k<adjn[u];k++){int e=adjE[u][k],v=EA[e]==u?EB[e]:EA[e];if(done[v])continue;float t=ES[e],val=0,c=0;
   if(own[e]<0){if(noBuild)continue;c=trackc*ES[e];if(c>q->cash+300)continue;val=c*pbf-(railed[v]?0:grant);t+=wait;}else if(own[e]!=p)val=c=toll;
   float w=b+fmaxf(20,t*ptv+val);if(w<d[v]){d[v]=w;T_[s][v]=T_[s][u]+t;V_[s][v]=V_[s][u]+val;C_[s][v]=C_[s][u]+c;F_[s][v]=u==s?e:F_[s][u];}}}
 for(int i=0;i<nc;i++)if(d[i]>=INF)T_[s][i]=INF;have[s]=1;}
static void prep(int p){if(pv!=ver||pp!=p||pr!=rnd_no||pn!=noBuild+2*desp){memset(have,0,sizeof have);pv=ver;pp=p;pr=rnd_no;pn=noBuild+2*desp;
  double R=remain();pbf=1-asset(P[p].type)*fmin(1,(R-1)/9);ptv=110;if(desp)pbf*=.25;}}
// ---- planner: deliver what we hold, optionally picking up one more ticket on the way
static Tk*cand;static Train*ct;static double bestS;static int bestTgt,bestPick;static double avail,mult;static int curReg,curIdx,p_;
static void dfs(int at,int mask,int st,double t,double v,double cash,double pay,int firstT,int firstP){
 for(int i=0;i<=ct->nt+1;i++){int dst;double gp=0,gw=0;int nm=mask,ns=st,ip=0;
  if(i<ct->nt){if(mask&(1<<i))continue;dst=ct->t[i].d;gp=gw=ct->t[i].pay;nm|=1<<i;}
  else if(i==ct->nt){if(!cand||st!=0)continue;dst=cand->o;ns=1;ip=1;}
  else{if(!cand||st!=1)continue;dst=cand->d;gp=cand->pay;gw=gp*mult;ns=2;}
  if(!have[at])dij(p_,at);if(T_[at][dst]>=INF)continue;
  double nt=t+T_[at][dst],c2=cash-C_[at][dst];if(nt>avail||c2<0)continue;double nv=v+V_[at][dst];
  int ft=firstT<0?dst:firstT,fp=firstT<0?ip:firstP;
  if(!ip){double s=(pay+gw-nv)/(nt+1.5);if(ft==ct->lasttgt)s*=1.3;if(s>bestS){bestS=s;bestTgt=ft;bestPick=fp?curReg*10+curIdx:-1;}}
  dfs(dst,nm,ns,nt,nv,c2+gp,pay+gw,ft,fp);}}
static int plan(int p,Train*t,int move,Train*other){prep(p);p_=p;ct=t;bestS=desp?-80:0;bestTgt=-1;bestPick=-1;avail=move+(remain()-1)*t->speed;
 cand=0;dfs(t->city,0,0,0,0,P[p].cash,0,-1,0);
 if(t->nt<t->nslot)for(int r=0;r<nr;r++)for(int k=0;k<market;k++){cand=&M[r][k];
   if(other&&other->lasttgt==cand->o&&t->city!=cand->o)continue;
   if(base[t->city][cand->o]+cand->sp>avail||base[t->city][cand->o]>12)continue;
   int L=cand->sp>=longmin;mult=P[p].type==LOCAL?(L?.35:1.2):P[p].type==HAUL?(L?1.15:.5):1;curReg=r;curIdx=k;dfs(t->city,0,0,0,0,P[p].cash,0,-1,0);}
 return bestTgt>=0;}
// ---- ending
static int uf[NC];static int fnd(int x){while(uf[x]!=x)x=uf[x]=uf[uf[x]];return x;}
static int settledWith(int extra){for(int i=0;i<nc;i++)uf[i]=i;for(int e=0;e<NE;e++)if(inplay(e)&&(own[e]>=0||e==extra)){uf[fnd(EA[e])]=fnd(EB[e]);}
 int m=fnd(0);for(int r=0;r<nr;r++){if(fnd(r*6)!=m)return 0;int k=0;for(int i=0;i<6;i++)k+=fnd(r*6+i)==m;if(k<settle)return 0;}return 1;}
static int regions(int p){for(int i=0;i<nc;i++)uf[i]=i;for(int e=0;e<NE;e++)if(own[e]==p)uf[fnd(EA[e])]=fnd(EB[e]);int k=0;
 for(int r=0;r<nr;r++){int m=fnd(r*6),ok=1;for(int i=1;i<6;i++)ok&=fnd(r*6+i)==m;k+=ok;}return k;}
static double score(int p){return floor(P[p].cash/ppd)+regpt*regions(p);}
static int leading(int p){double s=score(p);for(int i=0;i<n;i++)if(i!=p&&score(i)>=s)return 0;return 1;}
static int built;
static int TR;
static int doBuild(int p,int e){if(TR&&own[e]<0&&P[p].cash>=trackc*ES[e])printf(" BUILD %s-%s $%.0f;",CN[EA[e]],CN[EB[e]],trackc*ES[e]);double c=trackc*ES[e];if(own[e]>=0||P[p].cash<c)return 0;
 if(refuse&&!trig&&!fixedend&&built>n*7){if(settledWith(e)&&P[p].type!=GOOBER&&!leading(p)&&rnd_no<cap_round)return 0;}
 P[p].cash-=c;P[p].spTrack+=c;if(rnd_no>0){double gg=grant*(!railed[EA[e]]+!railed[EB[e]]);P[p].cash+=gg;P[p].inGrant+=gg;}railed[EA[e]]=railed[EB[e]]=1;P[p].nTrk++;own[e]=p;P[p].net[EA[e]]=P[p].net[EB[e]]=1;ver++;built++;
 if(!trig&&!fixedend&&settledWith(-1)){trig=1;trigby=p;finalR=rnd_no+1;lastleft=n+1;}return 1;}
// cheapest way (new track only, own track free) to finish region r; returns cost, one legal edge in *fe
static double finishCost(int p,int r,int*fe,int*cnt){int done[6]={1,0,0,0,0,0};uint8_t inT[NC]={0};uint8_t add[NE]={0};inT[r*6]=1;double tot=0;*fe=-1;*cnt=0;
 for(int k=1;k<6;k++){double d[NC];int pe[NC];uint8_t dn[NC]={0};for(int i=0;i<nc;i++){d[i]=inT[i]?0:1e9;pe[i]=-1;}
  int hit=-1;for(;;){int u=-1;double b=1e9;for(int i=0;i<nc;i++)if(!dn[i]&&d[i]<b){b=d[i];u=i;}if(u<0)return 1e9;dn[u]=1;if(REG(u)==r&&!done[u%6]){hit=u;break;}
   for(int q=0;q<adjn[u];q++){int e=adjE[u][q],v=EA[e]==u?EB[e]:EA[e];double w=own[e]==p||add[e]?0:own[e]<0?trackc*ES[e]:1e9;if(b+w<d[v]){d[v]=b+w;pe[v]=e;}}}
  tot+=d[hit];done[hit%6]=1;int x=hit;while(!inT[x]){inT[x]=1;int e=pe[x];if(own[e]!=p&&!add[e]){add[e]=1;(*cnt)++;}x=EA[e]==x?EB[e]:EA[e];}
  if(tot>4000)return 1e9;}
 for(int e=0;e<NE;e++)if(add[e]&&(P[p].net[EA[e]]||P[p].net[EB[e]])){if(*fe<0||ES[e]<ES[*fe])*fe=e;}return tot;}
// goober: next edge toward settling everything, using anybody's rail
static int goobEdge(int p,int*need){for(int i=0;i<nc;i++)uf[i]=i;for(int e=0;e<NE;e++)if(inplay(e)&&own[e]>=0)uf[fnd(EA[e])]=fnd(EB[e]);
 int best=-1;double bd=1e9;*need=-1;double nd=1e9;
 for(int r=0;r<nr;r++){int m=fnd(r*6),k=0;for(int i=0;i<6;i++)k+=fnd(r*6+i)==m;
  for(int mode=0;mode<2;mode++){if(mode==0&&k>=settle)continue;double d[NC];int pe[NC];uint8_t dn[NC]={0};for(int i=0;i<nc;i++){d[i]=fnd(i)==m?0:1e9;pe[i]=-1;}
   int hit=-1;for(;;){int u=-1;double b=1e9;for(int i=0;i<nc;i++)if(!dn[i]&&d[i]<b){b=d[i];u=i;}if(u<0)break;dn[u]=1;
    if(fnd(u)!=m&&(mode?ISCAP[u]:REG(u)==r)){hit=u;break;}
    for(int q=0;q<adjn[u];q++){int e=adjE[u][q],v=EA[e]==u?EB[e]:EA[e];double w=own[e]>=0?0:ES[e];if(b+w<d[v]){d[v]=b+w;pe[v]=e;}}}
   if(hit<0)continue;double D=d[hit];int x=hit;while(pe[x]>=0){int e=pe[x],y=EA[e]==x?EB[e]:EA[e];if(own[e]<0){int leg=P[p].net[x]||P[p].net[y];for(int q=0;q<P[p].nt;q++)leg|=P[p].tr[q].edge<0&&(P[p].tr[q].city==x||P[p].tr[q].city==y);
      if(leg&&D<bd){bd=D;best=e;}if(D<nd){nd=D;*need=x;}}x=y;}}}
 return best;}
static void upgrade(int p,Train*t){Pl*q=&P[p];double R=remain(),k=300;int f=q->force;
 #define BUY(c) (q->cash>=(c)+k?(q->cash-=(c),q->spUp+=(c),1):0)
 int s7=0,s10=0,sl=0,tr=0,cr=0;
 if(f>=0){s7=f&1;s10=f>>1&1;sl=f>>2&1;tr=f>>3&1;cr=f>>4&1;}
 else switch(q->type){case BAL:s7=R>=5;s10=R>=6;sl=R>=6;tr=R>=7;break;case COMPACT:s7=R>=5;sl=R>=6;break;case SPRAWL:s7=R>=6;tr=R>=6;cr=R>=8;break;case HAUL:s7=R>=4;s10=R>=5;break;case LOCAL:sl=R>=5;break;case GOOBER:cr=1;}
 if(f>=0&&R<4)return;
 if(cr&&!q->crew&&BUY(crewc)){q->crew=1;q->bcrew++;return;}
 if(tr&&q->nt<2){int only=f>=0&&!(f&7);if(BUY(trainc)){Train*z=&q->tr[1];memset(z,0,sizeof*z);z->city=q->home;z->edge=-1;z->speed=s0;z->nslot=slots0;z->lasttgt=-1;q->nt=2;q->btrain++;q->rtrain=rnd_no;return;}(void)only;}
 if(s7&&t->speed==s0&&BUY(sp1)){t->speed=s1_;q->b7++;ver++;return;}
 if(sl&&t->nslot==slots0&&BUY(slotc)){t->nslot++;q->bslot++;return;}
 if(s10&&t->speed==s1_&&BUY(sp2)){t->speed=s2_;q->b10++;ver++;return;}}
#define LOG(...) if(TR)printf(__VA_ARGS__)
static void earn(Pl*q,Tk*t){LOG(" deliver %s->%s +$%d;",CN[t->o],CN[t->d],t->pay);q->cash+=t->pay;q->inTk+=t->pay;if(t->sp>=longmin)q->inLong+=t->pay;q->nTk++;}
static void turn(int p){Pl*q=&P[p];int builds=1+q->crew,upd=0;q->turns++;
 if(q->type==GOOBER)for(;builds>0&&!trig;builds--){int nd,e=goobEdge(p,&nd);if(e<0||!doBuild(p,e))break;}
 for(int ti=0;ti<q->nt;ti++){Train*t=&q->tr[ti];Train*ot=q->nt>1?&q->tr[1-ti]:0;int mv=t->speed,start=mv,did=0;
  if(t->edge>=0){int s=t->rem<mv?t->rem:mv;mv-=s;t->rem-=s;did=1;if(t->rem>0)continue;t->edge=-1;}
  for(int g=0;g<40;g++){int c=t->city;for(int i=0;i<t->nt;)if(t->t[i].d==c){earn(q,&t->t[i]);t->t[i]=t->t[--t->nt];}else i++;
   if(ISCAP[c]&&!upd){double b=q->spUp;upgrade(p,t);if(q->spUp>b){upd=1;builds+=0;}}
   noBuild=0;desp=0;int ok=plan(p,t,mv,ot);if(!ok){noBuild=1;ok=plan(p,t,mv,ot);noBuild=0;if(ok)noBuild=1;else{desp=1;ok=plan(p,t,mv,ot);if(!ok)desp=0;}}
   if(q->type==GOOBER&&!trig&&q->cash>800){int nd,e=goobEdge(p,&nd);if(e<0&&nd>=0&&nd!=c){prep(p);if(!have[c])dij(p,c);if(T_[c][nd]<INF){bestTgt=nd;bestPick=-1;ok=1;}}}
   if(!ok){noBuild=desp=0;if(mv==start&&!did&&!trig){ // wagon toward something useful
      int bn=-1,bd=999;for(int k=0;k<adjn[c];k++){int e=adjE[c][k],v=EA[e]==c?EB[e]:EA[e],d=99;if(t->nt)d=base[v][t->t[0].d];else for(int r=0;r<nr;r++)for(int m=0;m<market;m++)if(base[v][M[r][m].o]<d)d=base[v][M[r][m].o];if(d<bd){bd=d;bn=v;}}
      if(bn>=0){t->city=bn;q->wagon++;}}
     else if(mv==start&&!did)q->idle++;break;}
   t->lasttgt=bestTgt;
   if(bestTgt==c){if(bestPick>=0){int r=bestPick/10,k=bestPick%10;LOG(" claim %s->%s $%d;",CN[M[r][k].o],CN[M[r][k].d],M[r][k].pay);t->t[t->nt++]=M[r][k];M[r][k]=draw(r);t->lasttgt=-1;did=1;noBuild=desp=0;continue;}noBuild=desp=0;break;}
   if(mv<=0){noBuild=desp=0;break;}
   if(!have[c])dij(p,c);int e=F_[c][bestTgt];noBuild=desp=0;if(e<0)break;
   if(own[e]<0){if(builds<=0||!doBuild(p,e)){if(mv==start&&!did)q->idle++;break;}builds--;}
   if(own[e]!=p){if(q->cash<toll)break;q->cash-=toll;q->paidToll+=toll;P[own[e]].cash+=toll;P[own[e]].inToll+=toll;}
   int v=EA[e]==c?EB[e]:EA[e],s=ES[e];did=1;LOG(" go %s%s;",CN[v],own[e]!=p?" (toll)":"");t->city=v;if(s>mv){t->edge=e;t->rem=s-mv;mv=0;break;}mv-=s;}}
 // leftover builds: along the planned route, then finishing regions, then ending the game if ahead
 while(builds>0){int done=0;
  if(remain()>2)for(int ti=0;ti<q->nt&&!done;ti++){Train*t=&q->tr[ti];if(t->lasttgt<0)continue;prep(p);int c=t->city;for(int g=0;g<30&&c!=t->lasttgt;g++){if(!have[c])dij(p,c);if(T_[c][t->lasttgt]>=INF)break;int e=F_[c][t->lasttgt];if(e<0)break;int v=EA[e]==c?EB[e]:EA[e];
     if(own[e]<0){if((q->net[c]||q->net[v]||(t->edge<0&&t->city==c))&&q->cash>=trackc*ES[e]+100)done=doBuild(p,e);break;}c=v;}}
  if(!done&&q->type!=GOOBER){double val=regpt*ppd,bg=0;int be=-1;int R=remain();double rw=(double[]){1,1,1.25,.9,1.1,0}[q->type];
   for(int r=0;r<nr;r++){int fe,ct_;double c=finishCost(p,r,&fe,&ct_);if(c>8e8||ct_==0||fe<0)continue;if(ct_>(R)*(1+q->crew)||c>q->cash+(R-1)*350)continue;if(q->cash<trackc*ES[fe]+(R>2?200:0))continue;double g=val*rw-c;if(g>bg){bg=g;be=fe;}}
   if(be>=0)done=doBuild(p,be);}
  if(!done&&grant>0&&q->type!=GOOBER){double bg=0;int be=-1;double k=q->type==LOCAL||q->type==COMPACT?500:300;prep(p);for(int e=0;e<NE;e++)if(inplay(e)&&own[e]<0&&(q->net[EA[e]]||q->net[EB[e]])){double c=trackc*ES[e],g=grant*(!railed[EA[e]]+!railed[EB[e]])-c*pbf;if(q->cash>=c+k&&g>bg){bg=g;be=e;}}if(be>=0)done=doBuild(p,be);}
  if(!done&&!trig&&!fixedend&&q->type!=GOOBER&&built>n*7&&leading(p))for(int e=0;e<NE&&!done;e++)if(inplay(e)&&own[e]<0&&(q->net[EA[e]]||q->net[EB[e]])&&trackc*ES[e]<=800&&q->cash>=trackc*ES[e]&&settledWith(e)){double s=score(p),o=0;for(int i=0;i<n;i++)if(i!=p&&score(i)>o)o=score(i);if(s-trackc*ES[e]/ppd>o)done=doBuild(p,e);}
  if(!done)break;builds--;}
}
typedef struct{int types[MAXP],force[MAXP];}Cfg;
static int endRound,endCap;
static void game(Cfg*c){memset(P,0,sizeof P);memset(M,0,sizeof M);for(int e=0;e<NE;e++)own[e]=-1;ver=0;pv=-1;memset(railed,0,sizeof railed);trig=0;trigby=-1;built=0;rnd_no=0;
 for(int r=0;r<nr;r++)for(int k=0;k<market;k++)M[r][k]=draw(r);
 uint8_t used[NC]={0};
 for(int p=0;p<n;p++){Pl*q=&P[p];q->type=c->types[p];q->force=c->force[p];q->cash=seedcash+seat*p;q->nt=1;double b=-1e9;int h=0;
  for(int i=0;i<nc;i++)if(!used[i]){double s=adjn[i]*40+ISCAP[i]*60+rf()*150;for(int k=0;k<adjn[i];k++)s-=ES[adjE[i][k]]*8;int bt=0;for(int k=0;k<market;k++){Tk*t=&M[REG(i)][k];if(t->o==i){int w=t->pay;if(q->type==LOCAL&&t->sp>=longmin)w=0;if(w>1500)w=1500;if(w>bt)bt=w;}}s+=bt*.15;
    for(int o=0;o<p;o++)if(REG(P[o].home)==REG(i))s-=150;if(s>b){b=s;h=i;}}
  used[h]=1;q->home=h;q->net[h]=1;Train*t=&q->tr[0];t->city=h;t->edge=-1;t->speed=s0;t->nslot=slots0;t->lasttgt=-1;}
 for(int k=0;k<3;k++)for(int j=0;j<n;j++){int p=k&1?n-1-j:j;Pl*q=&P[p];double b=-1e9;int be=-1;
  for(int e=0;e<NE;e++)if(inplay(e)&&own[e]<0&&(q->net[EA[e]]!=q->net[EB[e]])){int v=q->net[EA[e]]?EB[e]:EA[e];double s=-ES[e]*trackc*.5+(REG(v)==REG(q->home)?120:0)+adjn[v]*12+rf()*80;
    for(int r=0;r<nr;r++)for(int m=0;m<market;m++){Tk*t=&M[r][m];if((t->o==v&&q->net[t->d])||(t->d==v&&q->net[t->o]))s+=t->pay*.5;else if(q->net[t->o]&&t->sp>=longmin&&base[v][t->d]<t->sp)s+=t->pay*.06;}
    if(s>b){b=s;be=e;}}
  if(be>=0)doBuild(p,be);}
 trig=0;endCap=0;int stop=0;
 for(rnd_no=1;(rnd_no<=cap_round||(eq&&trig&&rnd_no<=finalR))&&!stop;rnd_no++){for(int p=0;p<n;p++){if(trig&&!eq){if(!lastturn||--lastleft<=0){stop=1;break;}}LOG("R%d P%d %s $%.0f:",rnd_no,p,TN[P[p].type],P[p].cash);turn(p);LOG(" => $%.0f\n",P[p].cash);}endRound=rnd_no;if(eq&&trig&&rnd_no>=finalR)break;if(fixedend&&rnd_no>=fixedend)break;}
 if(!trig&&!fixedend)endCap=1;}
static int cmp(const void*a,const void*b){return *(int*)a-*(int*)b;}
int main(int ac,char**av){int N=1000;char mode[16]="mix";n=4;S=88172645463325252ull;int fa=0,fb=0,ft=BAL;int quiet=0;
 for(int i=1;i<ac;i++){char*e=strchr(av[i],'=');if(!e)continue;*e=0;char*v=e+1;if(!strcmp(av[i],"n"))n=atoi(v);else if(!strcmp(av[i],"games"))N=atoi(v);else if(!strcmp(av[i],"mode"))strcpy(mode,v);else if(!strcmp(av[i],"rng"))S^=strtoull(v,0,10)*0x9E3779B97F4A7C15ull;else if(!strcmp(av[i],"force"))fa=atoi(v);else if(!strcmp(av[i],"rest"))fb=atoi(v);else if(!strcmp(av[i],"type"))ft=atoi(v);else if(!strcmp(av[i],"trace"))TR=atoi(v);else if(!strcmp(av[i],"quiet"))quiet=atoi(v);else{int k=0;for(Par*q=pars;q->k;q++)if(!strcmp(q->k,av[i])){*q->v=atof(v);k=1;}if(!k){fprintf(stderr,"? %s\n",av[i]);return 1;}}}
 for(int i=0;i<50;i++)rnd();nr=2*n;nc=nr*6;setup_graph();
 double w[NT]={0},g[NT]={0},st[NT][16]={{0}},sf[MAXP]={0};int*er=malloc(N*sizeof(int));double caps=0,trw=0,trn=0,mapf=0,margin=0;double fw=0,fs=0,os=0,fbuy=0;double A[16]={0};int ne=0;for(int e=0;e<NE;e++)ne+=inplay(e);double lt=0;double wint=0;
 for(int k=0;k<N;k++){Cfg c;for(int p=0;p<n;p++){c.force[p]=-1;c.types[p]=BAL;}int sp=-1;
  if(!strcmp(mode,"mix")){for(int p=0;p<n;p++)c.types[p]=ri(5);}
  else if(!strcmp(mode,"all")){for(int p=0;p<n;p++)c.types[p]=ri(6);}
  else if(!strcmp(mode,"goober")){for(int p=0;p<n;p++)c.types[p]=ri(5);c.types[sp=ri(n)]=GOOBER;}
  else if(!strcmp(mode,"force")){sp=ri(n);for(int p=0;p<n;p++){c.types[p]=ft;c.force[p]=fb;}c.force[sp]=fa;}
  game(&c);er[k]=endRound;caps+=endCap;for(int p=0;p<n;p++){Pl*q=&P[p];double x=seedcash+seat*p+q->inGrant+q->inTk+q->inToll-q->paidToll-q->spTrack-q->spUp;if(fabs(x-q->cash)>.01||q->cash<0){printf("AUDIT FAIL\n");exit(1);}}double sc[MAXP],b=-1,b2=-1;int nw=0;for(int p=0;p<n;p++){sc[p]=score(p);if(sc[p]>b){b2=b;b=sc[p];}else if(sc[p]>b2)b2=sc[p];}for(int p=0;p<n;p++)nw+=sc[p]==b;margin+=b-b2;wint+=b;
  for(int p=0;p<n;p++){Pl*q=&P[p];double win=sc[p]==b?1.0/nw:0;w[q->type]+=win;g[q->type]++;sf[p]+=win;double r=regions(p);double z[]={sc[p],q->cash,r,q->nTrk,q->inTk,q->inLong,q->inToll,q->nTk,q->idle+q->wagon,q->b7+0.,q->b10+0.,q->bslot+0.,q->btrain+0.,q->bcrew+0.,q->turns+0.,q->inToll/(q->inTk+q->inToll+1)};for(int i=0;i<16;i++){st[q->type][i]+=z[i];A[i]+=z[i];}
   if(p==sp){fw+=win;fs+=sc[p];fbuy+=q->spUp>0;}else os+=sc[p];if(trig&&p==trigby){trn++;trw+=win;}}
  mapf+=(double)built/ne;}
 qsort(er,N,sizeof(int),cmp);double T=(double)N*n;
 printf("n=%d %s end %d/%d/%d cap%% %.0f map%% %.0f | score %.1f win %.1f margin %.1f | income $%.0f (long %.0f%% toll %.1f%%) tk %.1f trk %.1f reg %.2f stuck/turn %.2f",n,mode,er[N/10],er[N/2],er[N*9/10],100*caps/N,100*mapf/N,A[0]/T,wint/N,margin/N,(A[4]+A[6])/T,100*A[5]/A[4],100*A[6]/(A[4]+A[6]),A[7]/T,A[3]/T,A[2]/T,A[8]/A[14]);
 if(trn)printf(" | trigger-er wins %.0f%% (fair %.0f)",100*trw/trn,100./n);puts("");
 if(!strcmp(mode,"goober")||!strcmp(mode,"force"))printf("   special: win %.1f%% (fair %.1f) score %.1f vs others %.1f bought %.0f%%\n",100*fw/N,100./n,fs/N,os/N/(n-1),100*fbuy/N);
 if(!quiet){printf("   seats:");for(int p=0;p<n;p++)printf(" %.0f",100*sf[p]/N);puts("");for(int t=0;t<NT;t++)if(g[t])printf("   %-13s win/fair %.2f score %.1f cash %.0f reg %.2f trk %.1f tk %.1f income %.0f long%% %.0f stuck %.2f | s7 %.2f s10 %.2f slot %.2f train %.2f crew %.2f\n",TN[t],w[t]/g[t]*n,st[t][0]/g[t],st[t][1]/g[t],st[t][2]/g[t],st[t][3]/g[t],st[t][7]/g[t],(st[t][4]+st[t][6])/g[t],100*st[t][5]/st[t][4],st[t][8]/st[t][14],st[t][9]/g[t],st[t][10]/g[t],st[t][11]/g[t],st[t][12]/g[t],st[t][13]/g[t]);}
 return 0;}
