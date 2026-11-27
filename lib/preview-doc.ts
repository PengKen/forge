// A srcdoc iframe resolves relative and "#hash" URLs against the parent page, so an unhandled
// link click or form submit would load Forge itself inside the preview.
const GUARD = `<script>(function(){
var scrollToHash=function(hash){
  var id=decodeURIComponent(hash.slice(1));
  var target=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);
  if(target)target.scrollIntoView();
  else if(!id||id==="top")window.scrollTo(0,0);
};
window.addEventListener("click",function(event){
  if(event.defaultPrevented)return;
  var link=event.target&&event.target.closest&&event.target.closest("a[href]");
  if(!link)return;
  var href=link.getAttribute("href")||"";
  if(/^(javascript|mailto|tel):/i.test(href))return;
  event.preventDefault();
  if(href.charAt(0)==="#")scrollToHash(href);
});
window.addEventListener("submit",function(event){
  if(!event.defaultPrevented)event.preventDefault();
});
})();</script>`;

export const withPreviewGuard = (html: string) => {
  if (!html) return html;
  const head = html.match(/<head[^>]*>/i);
  if (head?.index !== undefined) {
    const end = head.index + head[0].length;
    return html.slice(0, end) + GUARD + html.slice(end);
  }
  return GUARD + html;
};
