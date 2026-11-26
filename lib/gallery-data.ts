export type GalleryCategory = "效率工具" | "生活方式" | "创意互动";

export type GalleryApp = {
  id: string;
  title: string;
  description: string;
  category: GalleryCategory;
  html: string;
  source: "builtin" | "local" | "cloud";
  slug?: string;
  authorName?: string;
  createdAt: number;
};

const todoHtml = `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>今日清单</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#f4f7fb;color:#182033;font-family:Inter,"PingFang SC",sans-serif}
main{width:min(680px,calc(100% - 32px));margin:auto;padding:54px 0}header{display:flex;align-items:end;justify-content:space-between;margin-bottom:24px}
h1{margin:0;font-size:36px}header p{margin:7px 0 0;color:#728096}.count{color:#635bff;font-weight:700}
form{display:flex;gap:10px;background:white;padding:12px;border:1px solid #e5eaf1;border-radius:18px;box-shadow:0 14px 40px #25314d10}
input{min-width:0;flex:1;border:0;padding:10px;font-size:15px;outline:0}button{border:0;border-radius:12px;background:#635bff;color:white;padding:11px 17px;font-weight:700;cursor:pointer}
ul{display:grid;gap:10px;padding:0;margin:18px 0;list-style:none}li{display:flex;align-items:center;gap:12px;background:white;border:1px solid #e5eaf1;border-radius:16px;padding:16px}
li.done span{text-decoration:line-through;color:#9aa5b5}.check{width:22px;height:22px;padding:0;border-radius:50%;background:#eef0ff;color:#635bff}.delete{margin-left:auto;padding:6px 9px;background:#f5f6f8;color:#9a5460}
</style></head><body><main><header><div><h1>今日清单</h1><p>把重要的事情，一件件完成。</p></div><div class="count" id="count"></div></header>
<form id="form"><input id="input" placeholder="添加一项新任务…" autocomplete="off"><button>添加</button></form><ul id="list"></ul></main>
<script>
let tasks=[{text:"整理今天的工作重点",done:true},{text:"完成产品方案初稿",done:false},{text:"散步 20 分钟",done:false}];
const list=document.querySelector("#list"),count=document.querySelector("#count");
function render(){list.innerHTML=tasks.map((t,i)=>'<li class="'+(t.done?'done':'')+'"><button class="check" onclick="toggle('+i+')">'+(t.done?'✓':'')+'</button><span>'+t.text+'</span><button class="delete" onclick="removeTask('+i+')">删除</button></li>').join("");count.textContent=tasks.filter(t=>t.done).length+" / "+tasks.length+" 已完成"}
function toggle(i){tasks[i].done=!tasks[i].done;render()}function removeTask(i){tasks.splice(i,1);render()}
document.querySelector("#form").onsubmit=e=>{e.preventDefault();const input=document.querySelector("#input");if(!input.value.trim())return;tasks.push({text:input.value.trim(),done:false});input.value="";render()};render();
</script></body></html>`;

const focusHtml = `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>专注空间</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(145deg,#101827,#253657);color:#fff;font-family:Inter,"PingFang SC",sans-serif}
main{text-align:center;width:min(520px,calc(100% - 32px));padding:44px;border:1px solid #ffffff22;border-radius:32px;background:#ffffff0d;box-shadow:0 30px 90px #0005;backdrop-filter:blur(18px)}
.label{display:inline-block;padding:7px 12px;border-radius:99px;background:#8b9dff24;color:#b9c5ff;font-size:13px}h1{font-size:22px;margin:20px 0 8px}.time{font-size:clamp(72px,20vw,112px);font-weight:800;letter-spacing:-7px;margin:18px 0 28px}
.actions{display:flex;justify-content:center;gap:10px}button{border:1px solid #ffffff2b;border-radius:14px;padding:13px 20px;background:#ffffff12;color:#fff;font-weight:700;cursor:pointer}
button.primary{background:#8b9dff;border-color:#8b9dff;color:#101827}.hint{margin-top:28px;color:#aeb9cd;font-size:13px}
</style></head><body><main><span class="label">深度专注</span><h1 id="title">保持专注，完成此刻</h1><div class="time" id="time">25:00</div>
<div class="actions"><button class="primary" id="toggle">开始专注</button><button id="reset">重置</button></div><div class="hint">完成一轮后，记得休息 5 分钟</div></main>
<script>
let left=1500,timer=null;const time=document.querySelector("#time"),toggle=document.querySelector("#toggle");
function draw(){time.textContent=String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0")}
toggle.onclick=()=>{if(timer){clearInterval(timer);timer=null;toggle.textContent="继续"}else{toggle.textContent="暂停";timer=setInterval(()=>{if(left>0){left--;draw()}else{clearInterval(timer);timer=null;toggle.textContent="再来一轮";document.querySelector("#title").textContent="太棒了，休息一下吧"}},1000)}};
document.querySelector("#reset").onclick=()=>{clearInterval(timer);timer=null;left=1500;toggle.textContent="开始专注";document.querySelector("#title").textContent="保持专注，完成此刻";draw()};
</script></body></html>`;

const paletteHtml = `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>灵感配色</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#fffaf5;color:#292524;font-family:Inter,"PingFang SC",sans-serif}main{width:min(900px,calc(100% - 32px));margin:auto;padding:52px 0}
header{display:flex;align-items:center;justify-content:space-between;margin-bottom:28px}h1{margin:0;font-size:36px}p{color:#78716c}button{border:0;border-radius:13px;padding:12px 17px;background:#292524;color:white;font-weight:700;cursor:pointer}
.palette{display:grid;grid-template-columns:repeat(5,1fr);height:420px;overflow:hidden;border-radius:28px;box-shadow:0 22px 60px #5b46341f}.color{display:flex;align-items:end;justify-content:center;padding:24px 8px;cursor:pointer;transition:.25s}.color:hover{padding-bottom:34px}
.color span{padding:7px 9px;border-radius:9px;background:#ffffffcc;color:#292524;font:700 12px monospace;box-shadow:0 4px 14px #0002}.tip{text-align:center;font-size:13px;margin-top:18px}
@media(max-width:600px){.palette{grid-template-columns:1fr;height:auto}.color{min-height:100px}header{align-items:start}.palette{border-radius:20px}}
</style></head><body><main><header><div><h1>灵感配色</h1><p>每一次生成，都是新的视觉起点。</p></div><button id="generate">换一组</button></header><div class="palette" id="palette"></div><p class="tip" id="tip">点击色块即可复制色值</p></main>
<script>
const sets=[["#264653","#2A9D8F","#E9C46A","#F4A261","#E76F51"],["#5F0F40","#9A031E","#FB8B24","#E36414","#0F4C5C"],["#22223B","#4A4E69","#9A8C98","#C9ADA7","#F2E9E4"],["#006D77","#83C5BE","#EDF6F9","#FFDDD2","#E29578"]];let index=0;
function draw(){document.querySelector("#palette").innerHTML=sets[index].map(c=>'<div class="color" style="background:'+c+'" data-color="'+c+'"><span>'+c+'</span></div>').join("")}
document.querySelector("#generate").onclick=()=>{index=(index+1)%sets.length;draw()};document.querySelector("#palette").onclick=e=>{const el=e.target.closest(".color");if(!el)return;navigator.clipboard?.writeText(el.dataset.color);document.querySelector("#tip").textContent="已复制 "+el.dataset.color};draw();
</script></body></html>`;

export const galleryCategories: Array<"全部" | GalleryCategory> = [
  "全部",
  "效率工具",
  "生活方式",
  "创意互动",
];

export const builtinGalleryApps: GalleryApp[] = [
  {
    id: "builtin-today-list",
    title: "今日清单",
    description: "轻量待办工具，可添加、完成和删除每日任务。",
    category: "效率工具",
    html: todoHtml,
    source: "builtin",
    createdAt: 3,
  },
  {
    id: "builtin-focus-space",
    title: "专注空间",
    description: "沉浸式番茄钟，支持开始、暂停和重置计时。",
    category: "生活方式",
    html: focusHtml,
    source: "builtin",
    createdAt: 2,
  },
  {
    id: "builtin-color-lab",
    title: "灵感配色",
    description: "一键生成配色组合，并可点击复制颜色值。",
    category: "创意互动",
    html: paletteHtml,
    source: "builtin",
    createdAt: 1,
  },
];
