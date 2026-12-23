"use strict";
// This separate local entry point intentionally ignores hosting settings, keys and accounts.
const {buildServer,desktopOrigin}=require("./app");
const {createLinkReader}=require("./links");

const server=buildServer({origin:desktopOrigin,desktop:true,links:createLinkReader()});
// A background preview ends by itself. A foreground launcher runs until closed.
if (process.argv.includes("--temporary")) {
  const idle=setTimeout(()=>server.close(),2*60*60*1000);
  idle.unref();
  server.on("request",req=>{
    if (req.method==="POST" && ["/api/link","/api/crosbi"].includes(req.url)) idle.refresh();
  });
}
server.on("error",err=>{
  console.error(err.code==="EADDRINUSE" ? "Port 41763 je zauzet. Provjerite je li Zvanje već pokrenuto." : "Ne mogu pokrenuti lokalno Zvanje.");
  process.exitCode=1;
});
server.listen(Number(new URL(desktopOrigin).port),"127.0.0.1",()=>{
  console.log("Zvanje na ovom računalu · "+desktopOrigin+"/");
  console.log("Za predmet na GitHub Pages otvorite https://lusiki.github.io/zvanje/?citac=lokalni#pocetak");
  console.log("Za zaustavljanje pritisnite Ctrl+C.");
});
for (const signal of ["SIGTERM","SIGINT"]) process.once(signal,()=>server.close());
