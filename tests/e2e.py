# Full play-through with a fake wallet and stubbed ethers (not a test of the real chain).
# pip install playwright && playwright install chromium && python tests/e2e.py
from playwright.sync_api import sync_playwright as P
import os,http.server,threading,functools
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory=os.path.dirname(os.path.dirname(os.path.abspath(__file__))));H.log_message=lambda*a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
STUB='''
const st=window.__st={kind:0n,runs:0n,cats:[[],[],[]],sent:[],hp:240n};
export const getAddress=a=>a,formatEther=b=>Number(b)/1e18,formatUnits=(b,d)=>Number(b)/10**Number(d);
export class JsonRpcProvider{async getBalance(){return 5n*10n**18n} async estimateGas(){return 200000n} async send(){return '0x6fc23ac00'} async getBlockNumber(){return 99} async getTransactionReceipt(){return {status:1,logs:[{}]}}}
export class Contract{constructor(a,abi){this.a=a;this.interface={encodeFunctionData:(f,x)=>{st.f=f;st.sent.push([f,x.map(String)]);return '0x'},parseLog:()=>st.f=='openBox'?{name:'CatBorn',args:{seed:BigInt(st.cats[1].at(-1)),id:7n}}:null}}
async getAddress(){return this.a} async players(){return{runs:st.runs,streak:1n,invites:0n,joined:false,solana:false}} async boxes(){return{blk:5n,kind:st.kind}} async bossLevel(){return 2n} async bossHp(){return st.hp} async bossMax(){return 450n} async bossHit(){return true}
async catsOf(){return st.cats} async leaderboard(){return[['0x1111111111111111111111111111111111111111'],[1500n]]} async starPrice(){return 100000n} async usdt(){return '0xu'} async decimals(){return 6n} async balanceOf(){return 900000n} async allowance(){return 5n}}
window.__apply=()=>{const f=st.f;if(f=='finishRun'){st.kind=2n;st.runs=1n}if(f=='openBox'){st.kind=0n;st.cats=[[...st.cats[0],BigInt(7+st.cats[0].length)],[...st.cats[1],(0x3F000+st.cats[0].length*5+3)],[...st.cats[2],st.star||0]]}if(f=='buyStar'){st.kind=4n;st.star=1}if(f=='fuse'){st.kind=3n;st.cats=[[],[],[]]}};
'''
# plays the rhythm prompts with synthetic pointer events
BOT='''()=>{const cv=document.getElementById('cv');let held=false,a=0;const ev=(n,x,y,q)=>{const r=cv.getBoundingClientRect(),s=r.height/q.H;cv.dispatchEvent(new PointerEvent(n,{clientX:r.left+(x+q.ox)*s,clientY:r.top+y*s,pointerId:1,bubbles:true}))};
const f=()=>{const q=CatGame.qte();if(!q){held=false;requestAnimationFrame(f);return}const c=q.cur;if(c){const d=q.t-c.at;if(c.k=='h'){if(d>-.03){ev('pointerdown',c.x,c.y,q);ev('pointerup',c.x,c.y,q)}}else if(c.k=='s'){if(d>-.03){const b=q.cur&&q.bez(c,Math.min(1,Math.max(0,d/c.d)));ev(held?'pointermove':'pointerdown',b.x,b.y,q);held=true}}else if(d>0){if(!c.z){c.z=1;ev('pointerdown',c.x+80,c.y,q)}a+=.22;ev('pointermove',c.x+Math.cos(a)*80,c.y+Math.sin(a)*80,q)}}requestAnimationFrame(f)};f()}'''
with P() as p:
  b=p.chromium.launch();x=b.new_context(viewport={'width':400,'height':820});er=[]
  x.route('**/ethers.min.js',lambda r:r.fulfill(body=STUB,content_type='text/javascript'));x.route('**/config.js',lambda r:r.fulfill(body="window.CAT_CONFIG={contract:'0xC0',testnet:false}",content_type='text/javascript'));x.route('**/fonts.g*',lambda r:r.abort())
  g=x.new_page();g.on('pageerror',lambda e:er.append(str(e)))
  g.add_init_script("window.ethereum={request:async({method})=>{if(method=='eth_requestAccounts')return['0x1111111111111111111111111111111111111111'];if(method=='eth_chainId')return'0x60';if(method=='eth_sendTransaction'){__apply();return'0xabc'+__st.sent.length}}}")
  n=[0]
  def sh(x=''):n[0]+=1;g.wait_for_timeout(250);g.screenshot(path=f'/tmp/cat-{n[0]}.png')
  g.goto('http://127.0.0.1:8123/index.html');g.wait_for_timeout(700);sh()
  g.click('#how');g.click('#tN');g.click('#tN');sh();g.click('#tut [data-home]')
  g.click('#play');g.click('[data-a=auto]');sh();g.click('[data-a=begin]');g.click('#spd');g.mouse.move(200,260);g.mouse.down();g.wait_for_timeout(16000);sh();g.mouse.up()
  g.evaluate(BOT);qn=0;on=False
  while not g.locator('#res:not([hidden])').count():
    q=g.evaluate('!!CatGame.qte()')
    if q and not on:
      qn+=1;g.mouse.up()
      if qn<4:g.wait_for_timeout(1900);sh()
    if not q:g.mouse.up();g.mouse.down()
    on=q;g.wait_for_timeout(300)
  print('random QTE count',qn)
  g.mouse.up();sh();print(g.inner_text('#rS').replace('\n',' '));g.click('#hatchNow');sh();g.click('#hatch');g.wait_for_timeout(600);sh()
  g.click('#vM');sh();g.click('[data-i="4"]');g.click('[data-slot="3"]');g.click('#tabs [data-t=pro]');sh()
  g.click('#pN');g.click('[data-act=inj]');g.click('[data-act=save]');g.click('[data-act=open]',timeout=20000);g.wait_for_selector('#rv:not([hidden])',timeout=20000);print(g.inner_text('#vK'))
  g.click('#vM');g.click('#tabs [data-t=home]');print(g.inner_text('#who'));g.click('#login');sh();g.click('[data-act=usdt]');g.click('[data-act=open]',timeout=40000);g.wait_for_selector('#rv:not([hidden])',timeout=20000);g.click('#vM')
  g.click('[data-fu]');m=g.locator('#cG .card').count();g.click(f'[data-i="{m-1}"]');g.click(f'[data-i="{m-2}"]');g.click('[data-f]');g.wait_for_timeout(8000);print(g.evaluate("JSON.stringify(__st.sent)"))
  g.click('#net .hd [data-home]');g.set_viewport_size({'width':760,'height':720});sh();g.click('#play');g.click('[data-a=begin]');g.wait_for_timeout(5000);sh();g.set_viewport_size({'width':360,'height':640});g.wait_for_timeout(200);print(g.evaluate("[document.documentElement.scrollWidth,innerWidth]"),er)
