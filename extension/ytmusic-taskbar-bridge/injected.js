/*
 * YTMusicTaskbar Bridge — Media Site Adapter
 * Based in part on WebNowPlaying by keifufu (MIT License) with YTMusicTaskbar extensions
 * for queues, playlists, liked tracks, Twitch/Kick live streams & Picture-in-Picture.
 */
(()=>{"use strict";let _wnpSndOK=!1,_wnpPend=null,_wnpProbe=null,_wnpKF=null,_wnpKT=0,_wnpKLast=0,_wnpKRetry=null;const _wnpWav="data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==",_wnpCanSound=()=>_wnpSndOK||navigator.userActivation?.hasBeenActive?Promise.resolve(!0):new Promise(res=>{let a=null,done=!1;const fin=ok=>{done||(done=!0,res(ok))};try{a=new Audio(_wnpWav);const p=a.play();p&&"function"==typeof p.then?p.then(()=>{_wnpSndOK=!0,fin(!0);try{a.pause()}catch{}},t=>fin("NotAllowedError"!==t?.name)):fin(!0)}catch{fin(!0)}setTimeout(()=>{if(!done){fin(!0);try{a&&a.pause()}catch{}}},150)}),_wnpElVol=(v,x)=>{if(x<=0){v.muted=!0;return}const pl=!v.paused;v.volume=x/100;v.muted&&(v.muted=!1);pl&&v.paused&&(v.muted=!0,v.play().catch(()=>{}))},_wnpGo=(v,x,api)=>{try{if(api&&api(x))return}catch{}_wnpElVol(v,x)},_wnpLiveVol=(v,x,api)=>{x=Math.max(0,Math.min(100,+x||0));if(x>0&&(v.muted||0===v.volume)&&!_wnpSndOK&&!navigator.userActivation?.hasBeenActive){_wnpPend={v,x,api};_wnpProbe||(_wnpProbe=_wnpCanSound().then(ok=>{const r=_wnpPend;_wnpPend=null,_wnpProbe=null;r&&(ok?_wnpGo(r.v,r.x,r.api):console.warn("[YTMusicTaskbar] Browser blocked autoplay audio on this tab. Allow sound in site settings."))}));return}_wnpPend=null;_wnpGo(v,x,api)},_wnpTwP=()=>{const c=document.querySelector('[data-a-target="video-player"]');if(!c)return null;const k=Object.keys(c).find(k=>k.startsWith("__reactFiber$"));let f=k?c[k]:null;for(let n=0;f&&n<80;n++,f=f.return){const q=f.memoizedProps?.mediaPlayerInstance;if(q&&"function"==typeof q.setVolume&&"function"==typeof q.setMuted)return q}return null},_wnpTwApi=q=>x=>{x<=0?q.setMuted(!0):(q.setVolume(x/100),q.isMuted()&&q.setMuted(!1));return!0},_wnpKickFind=force=>{if(_wnpKF)return _wnpKF;const now=Date.now();if(!force&&now-_wnpKT<1500)return null;_wnpKT=now;const k=Object.keys(document).find(k=>k.startsWith("__reactContainer$"));if(!k)return null;const st=[document[k]],seen=new Set;let n=0;while(st.length&&n<6e4){const f=st.pop();if(!f||seen.has(f))continue;seen.add(f);n++;for(let h=f.memoizedState,c=0;h&&"object"==typeof h&&c<150;h=h.next,c++){const z=h.memoizedState;if("function"==typeof z&&1===z.length){let t="";try{t=Function.prototype.toString.call(z)}catch{}if(t.length<500&&t.includes("ivsLivestreamPlayer")&&t.includes("setVolume(")&&t.includes("setMuted("))return _wnpKF=z}}f.child&&st.push(f.child);f.sibling&&st.push(f.sibling)}return null},_wnpKickHover=v=>{const r=v.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;for(const t of["pointerover","pointerenter","mouseover","mouseenter","pointermove","mousemove"]){const E="p"===t[0]&&"function"==typeof PointerEvent?PointerEvent:MouseEvent;try{v.dispatchEvent(new E(t,{bubbles:!t.endsWith("enter"),cancelable:!0,clientX:x,clientY:y,pointerType:"mouse",view:window}))}catch{}}},_wnpKickApi=v=>x=>{_wnpKLast=x;if(!document.querySelector("#injected-channel-player #video-player"))return!1;const f=_wnpKickFind(!1);if(f){f(x/100);return!0}_wnpKickHover(v);clearTimeout(_wnpKRetry);_wnpKRetry=setTimeout(()=>{const g=_wnpKickFind(!0);if(g)try{g(_wnpKLast/100)}catch{}},300);return!1};class e extends Error{constructor(){super(),this.name="EventError"}}var t,o,n,r;!function(e){e[e.SUCCEEDED=1]="SUCCEEDED",e[e.FAILED=2]="FAILED"}(t||(t={})),function(e){e[e.PLAYING=0]="PLAYING",e[e.PAUSED=1]="PAUSED",e[e.STOPPED=2]="STOPPED"}(o||(o={})),function(e){e[e.NONE=0]="NONE",e[e.LIKE=1]="LIKE",e[e.LIKE_DISLIKE=2]="LIKE_DISLIKE",e[e.SCALE=3]="SCALE"}(n||(n={})),function(e){e[e.NONE=1]="NONE",e[e.ALL=2]="ALL",e[e.ONE=4]="ONE"}(r||(r={}));const a={id:0,name:"",title:"",artist:"",album:"",cover:"",state:o.STOPPED,duration:0,position:0,volume:100,rating:0,repeat:r.NONE,shuffle:!1,ratingSystem:n.NONE,availableRepeat:r.NONE,canSetState:!1,canSkipPrevious:!1,canSkipNext:!1,canSetPosition:!1,canSetVolume:!1,canSetRating:!1,canSetRepeat:!1,canSetShuffle:!1,createdAt:0,updatedAt:0,activeAt:0};function i(){return navigator.mediaSession.metadata?.artwork&&navigator.mediaSession.metadata?.artwork.length?navigator.mediaSession.metadata.artwork.reduce(((e,t)=>{const o=parseInt(e.sizes?.split("x")[1]||"0");return parseInt(t.sizes?.split("x")[1]||"0")-o>0?t:e}),navigator.mediaSession.metadata.artwork[0]).src:""}function s(e){return e.toLowerCase().replace(/\b\w/g,(e=>e.toUpperCase()))}const l=e=>{const t=e.split(":");if(t.length>=2){const e=parseInt(t[t.length-1])??0,o=60*(parseInt(t[t.length-2])??0);return 3600*(t.length>2?parseInt(t[0])??0:0)+o+e}return 0},u={useGeneric:!1,useGenericList:!1,isListBlocked:!1,genericList:["streamable.com","www.adultswim.com"],customAdapters:[],enabledBuiltInAdapters:["Rainmeter Adapter"],disabledSites:[],useTelemetry:!1,useDesktopPlayers:!0,enabledSanitizationId:["sanitizeArtist"],rejectedPermissions:!1,YouTubeSkipChapters:!1};const c=()=>{return e={event:"getSettings"},t=u,new Promise((o=>{"undefined"!=typeof chrome&&chrome.runtime?.id?chrome.runtime.sendMessage(e,(e=>{o(e)})):o(t)}));var e,t};function d(t){if(t)return t;throw new e}function m(e){return new Proxy(e,{get:function(e,t){const o=e[t];return"function"==typeof o?function(...t){let n=o.apply(e,t);return"name"===o.name&&"Generic"==n&&(n=s(window.location.hostname.split(".").slice(-2).join("."))),"number"==typeof n?n=isNaN(n)?"volume"===o.name?100:0:Math.round(n):"string"==typeof n&&(n=n.trim(),n=n.replaceAll("\n","")),n}:o}})}const p=(e,t,{toggleLike:o})=>{const n=e.info.rating();(t>=3&&5!==n||t<3&&5===n)&&o()},S=(e,t,{toggleLike:o,toggleDislike:n})=>{const r=e.info.rating();return 0===t&&5===r?o():0===t&&1===r?n():void(t>=3&&5!==r?o():t<3&&1!==r&&n())};function f(e,t,o,n){const r=t[o],a=(t[n]-r+3)%3;let i=0;const s=()=>{i<a&&(e.click(),i++,setTimeout(s,100))};s()}function y(e,t,n){const r=t===o.PAUSED??t===o.PLAYING;r&&(n===o.STOPPED??n===o.PAUSED)||(r||n!==o.PLAYING)&&e.click()}function g(e){return!!e&&!e.disabled}let v=u;function b(e,t){return{ratingSystem:n.NONE,availableRepeat:r.NONE,canSetState:!!e.events.setState,canSkipPrevious:!!e.events.skipPrevious,canSkipNext:!!e.events.skipNext,canSetPosition:!!e.events.setPosition,canSetVolume:!!e.events.setVolume,canSetRating:!!e.events.setRating,canSetRepeat:!!e.events.setRepeat,canSetShuffle:!!e.events.setShuffle,...t}}function h(e,t){return 0===e.info.duration()?0:t/e.info.duration()}const w=()=>window.MusicKit,P=()=>w()?.getInstance(),k={debug:{getMusicKit:w,getInstance:P},init:null,ready:()=>!!P(),info:m({name:()=>"Apple Music",title:()=>P()?.nowPlayingItem?.attributes.name??"",artist:()=>P()?.nowPlayingItem?.attributes.artistName??"",album:()=>P()?.nowPlayingItem?.attributes.albumName??"",cover:()=>{const e=P()?.nowPlayingItem?.attributes.artwork;if(!e)return"";const t=w()?.formatArtworkURL?.(e,512,512);return t||""},state:()=>{const e=P()?.playbackState;switch(e){default:case 0:case 1:return o.STOPPED;case 2:return o.PLAYING;case 3:return o.PAUSED}},position:()=>P()?.currentPlaybackTime??0,duration:()=>P()?.currentPlaybackDuration??0,volume:()=>100*P()?.volume??100,rating:()=>0,repeat:()=>{const e=P()?.repeatMode;switch(e){default:case 0:return r.NONE;case 1:return r.ONE;case 2:return r.ALL}},shuffle:()=>1==P()?.shuffleMode??!1}),events:{setState:e=>{switch(e){case o.STOPPED:d(P().play)();break;case o.PAUSED:d(P().pause)();break;case o.PLAYING:d(P().play)()}},skipPrevious:()=>d(P()?.skipToPreviousItem)(),skipNext:()=>d(P()?.skipToNextItem)(),setPosition:e=>d(P()?.seekToTime)(e),setVolume:e=>d(P()).volume=e/100,setRating:null,setRepeat:e=>{switch(e){case r.NONE:d(P()).repeatMode=0;break;case r.ONE:d(P()).repeatMode=1;break;case r.ALL:d(P()).repeatMode=2}},setShuffle:e=>d(P()).shuffleMode=e?1:0},controls:()=>b(k,{availableRepeat:r.NONE|r.ALL|r.ONE,ratingSystem:n.NONE,canSetState:P()?.capabilities?.canPause??!1,canSkipPrevious:P()?.capabilities?.canSkipToPreviousItem??!1,canSkipNext:P()?.capabilities?.canSkipToNextItem??!1,canSetPosition:P()?.capabilities?.canSeek??!1,canSetVolume:P()?.capabilities?.canSetVolume??!1,canSetRating:!1,canSetRepeat:P()?.capabilities?.canSetRepeatMode??!1,canSetShuffle:P()?.capabilities?.canSetShuffleMode??!1})},N=k,E=()=>window.collectionPlayer.player2,A={debug:{getPlayer:E},init:null,ready:()=>!!document.querySelector("audio")?.src,info:m({name:()=>"Bandcamp",title:()=>E()?.currentTrack().trackData.title??"",artist:()=>E()?.currentTrack().trackData.artist??"",album:()=>E()?.currentTrack().title??"",cover:()=>E()?.currentTrack().artURL??"",state:()=>"playing"===E()?.currentState()?o.PLAYING:"paused"===E()?.currentState()?o.PAUSED:o.STOPPED,position:()=>E()?.position()??0,duration:()=>E()?.duration()??0,volume:()=>100*E()?.volume()??100,rating:()=>0,repeat:()=>r.NONE,shuffle:()=>!1}),events:{setState:e=>{if(e===o.STOPPED)return d(E()?.stop)();A.info.state()!==e&&d(E()?.playPause)()},skipPrevious:()=>d(E()?.prev)(),skipNext:()=>d(E()?.next)(),setPosition:e=>{d(E()?.seeking)(!0),d(E()?.position)(e),d(E()?.seeking)(!1)},setVolume:e=>d(E()?.volume)(e/100),setRating:null,setRepeat:null,setShuffle:null},controls:()=>b(A,{canSkipPrevious:E()?.hasPrev(),canSkipNext:E()?.hasNext()})},q=A,_=()=>window.dzPlayer,L={debug:{getPlayer:_},init:null,ready:()=>!!navigator.mediaSession.metadata&&!!document.querySelector(".track-link"),info:m({name:()=>"Deezer",title:()=>_()?.getSongTitle()??"",artist:()=>_()?.getArtistName()??"",album:()=>_()?.getAlbumTitle()??"",cover:()=>{const e=_()?.getCover();return e?`https://e-cdns-images.dzcdn.net/images/cover/${e}/512x512-000000-80-0-0.jpg`:""},state:()=>_()?.playing?o.PLAYING:_()?.paused?o.PAUSED:o.STOPPED,position:()=>_()?.position??0,duration:()=>_()?.duration??0,volume:()=>_()?.muted?0:100*_()?.volume??100,rating:()=>{const e=document.querySelectorAll(".track-actions svg")[2];return e&&"HeartIcon"===e.getAttribute("data-testid")?5:0},repeat:()=>2===_()?.repeat?r.ONE:1===_()?.repeat?r.ALL:r.NONE,shuffle:()=>_()?.shuffle??!1}),events:{setState:e=>{switch(e){case o.STOPPED:d(_()?.control?.stop)();break;case o.PAUSED:d(_()?.control?.pause)();break;case o.PLAYING:d(_()?.control?.play)()}},skipPrevious:()=>d(_()?.control?.prevSong)(),skipNext:()=>d(_()?.control?.nextSong)(),setPosition:t=>{const o=h(L,t);if(!d(_()?.control?.canSeek)())throw new e;d(_()?.control?.seek)(o)},setVolume:e=>d(_()?.control?.setVolume)(e/100),setRating:t=>{p(L,t,{toggleLike:()=>{const t=document.querySelectorAll(".track-actions button")[2];if(!t)throw new e;t.click()}})},setRepeat:e=>{const t={[r.NONE]:0,[r.ALL]:1,[r.ONE]:2};d(_()?.control?.setRepeat)(t[e])},setShuffle:e=>d(_()?.control?.setShuffle)(e)},controls:()=>b(L,{ratingSystem:n.LIKE,availableRepeat:r.NONE|r.ALL|r.ONE,canSkipPrevious:!document.querySelectorAll(".player-controls button")[0]?.disabled,canSkipNext:!document.querySelectorAll(".player-controls button")[2]?.disabled})},D=L;let I,O,T="",R=!1;window.addEventListener("beforeunload",(()=>{clearInterval(I)}));let x=[];const B={debug:{},init:()=>{R||(R=!0,console.log(`Initializing generic site: ${location.hostname}`),I=setInterval((()=>{!function(){for(let e=0;e<document.getElementsByTagName("audio").length;e++)null===document.getElementsByTagName("audio")[e].ontimeupdate&&(document.getElementsByTagName("audio")[e].ontimeupdate=function(){x.push(this)});for(let e=0;e<document.getElementsByTagName("video").length;e++)null===document.getElementsByTagName("video")[e].ontimeupdate&&(document.getElementsByTagName("video")[e].ontimeupdate=function(){x.push(this)})}(),function(){if(x.length>0){if(x.indexOf(O)<0){const e=x.filter((e=>!e.muted&&e.volume>0));e.length>0&&(O=e[e.length-1])}}else if(!O){const e=Array.from(document.getElementsByTagName("audio"));for(const t of e)if(t.duration>0){O=t;break}if(!O){const e=Array.from(document.getElementsByTagName("video"));for(const t of e)if(t.duration>0){O=t;break}}x=[]}}()}),1e3))},ready:()=>!!O,info:m({name:()=>"Generic",title:()=>{if(navigator.mediaSession.metadata?.title)return navigator.mediaSession.metadata.title;let e="";const t=document.querySelector('meta[property="og:title"]'),o=document.querySelector('meta[name="title"]');if(e=null!==t&&t.getAttribute("content")?t.getAttribute("content"):null!==o&&o.getAttribute("content")?o.getAttribute("content"):document.title,e=(e=>e.replace(/[\u25A0\u2759\u275A\u25AE\u25AE\u25B6\u25BA\u25B7\u2758\u25FC]/g,"").trim().replace(/\s+/g," "))(e),e.includes(", by")){const t=e.split(", by");e=t[0].trim(),T=t[1].trim()}else if(e.includes("by:")){const t=e.split("by:");e=t[0].trim(),T=t[1].trim()}return e},artist:()=>navigator.mediaSession.metadata?.artist?navigator.mediaSession.metadata.artist:""!==T?T:s(window.location.hostname.split(".").slice(-2)[0]),album:()=>navigator.mediaSession.metadata?.album?navigator.mediaSession.metadata.album:"",cover:()=>{const e=i();if(e)return e;const t=O?.getAttribute("poster");if(t)return t.startsWith("http")?t:window.location.origin+t;const o=document.querySelector('meta[property="og:image"]')?.getAttribute("content");return o?o.startsWith("http")?o:window.location.origin+o:""},state:()=>{switch(navigator.mediaSession.playbackState){case"playing":return o.PLAYING;case"paused":return o.PAUSED;default:return O?O.paused?o.PAUSED:o.PLAYING:o.STOPPED}},position:()=>O?.currentTime??0,duration:()=>O?.duration??0,volume:()=>O?.muted?0:100*(O?.volume??1),rating:()=>0,repeat:()=>O?.loop?r.ONE:r.NONE,shuffle:()=>!1}),events:{setState:t=>{if(!O)throw new e;switch(t){case o.STOPPED:case o.PAUSED:O.pause();break;case o.PLAYING:O.play()}},skipPrevious:()=>{if(!O)throw new e;O.currentTime=0},skipNext:()=>{if(!O)throw new e;O.currentTime=O.duration},setPosition:t=>{if(!O)throw new e;O.currentTime=t},setVolume:t=>{if(!O)throw new e;O.muted=!1,O.volume=t/100},setRating:null,setRepeat:t=>{if(!O)throw new e;O.loop=t===r.ONE},setShuffle:null},controls:()=>b(B,{availableRepeat:r.NONE|r.ONE,canSkipPrevious:!!O,canSkipNext:!!O})},C=B,V=()=>window.player,Y=()=>window.player_data,M={debug:{getPlayer:V,getPlayerData:Y},init:null,ready:()=>!!document.querySelector("video"),info:m({name:()=>"Invidious",title:()=>Y()?.title??"",artist:()=>document.querySelector("#channel-name")?.innerText??"",album:()=>document.querySelector("#playlist a")?.innerText??"",cover:()=>{const e=V()?.poster?.();return e?document.location.origin+e:""},state:()=>!0===V()?.paused?.()?o.PAUSED:!1===V()?.paused?.()?o.PLAYING:o.STOPPED,position:()=>V()?.currentTime?.()??0,duration:()=>V()?.duration?.()??0,volume:()=>100*(V()?.volume?.()??1),rating:()=>0,repeat:()=>V()?.loop?.()?r.ONE:r.NONE,shuffle:()=>!1}),events:{setState:e=>{switch(e){case o.STOPPED:d(V()?.stop)();break;case o.PAUSED:d(V()?.pause)();break;case o.PLAYING:d(V()?.play)()}},skipPrevious:()=>{document.referrer.includes(window.location.host)&&window.history.back()},skipNext:()=>{const t=document.querySelector(".thumbnail");if(!t)throw new e;t.click()},setPosition:e=>d(V()?.currentTime)(e),setVolume:e=>d(V()?.volume)(e),setRating:null,setRepeat:e=>d(V()?.loop)(e===r.ONE),setShuffle:null},controls:()=>b(M,{availableRepeat:r.NONE|r.ONE,canSkipPrevious:document.referrer.includes("window.location.host"),canSkipNext:!!document.querySelector(".thumbnail")})},U=M,G=()=>document.querySelector("video")??document.querySelector("audio[src]"),K={debug:{getPlayer:G},init:null,ready:()=>!(!document.querySelector("video")&&!document.querySelector("audio[src]")),info:m({name:()=>"Jellyfin",title:()=>navigator.mediaSession.metadata?.title??document.querySelector(".pageTitle")?.innerText??"",artist:()=>navigator.mediaSession.metadata?.artist??"",album:()=>navigator.mediaSession.metadata?.album??"",cover:()=>{if(G()?.src?.includes("/Videos/")){const e=G()?.src?.split("/Videos/")[1].split("/")[0].split("?")[0];if(e)return`${window.location.origin}/Items/${e}/Images/Primary`}const e=i();if(e)return e;const t=G()?.getAttribute("poster");return t?t.startsWith("http")?t:window.location.origin+t:""},state:()=>{const e=G();return e?e.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>G()?.currentTime??0,duration:()=>G()?.duration??0,volume:()=>{const e=G();return e?e.muted?0:Math.round(e.volume**(1/3)*100):0},rating:()=>"true"===document.querySelector(".nowPlayingBarUserDataButtons > button[data-isfavorite]")?.getAttribute("data-isfavorite")?5:0,repeat:()=>{const e=document.querySelector(".toggleRepeatButton"),t=e?.querySelector("span");return t?t.classList.contains("repeat_one")?r.ONE:e?.classList.contains("buttonActive")?r.ALL:r.NONE:r.NONE},shuffle:()=>document.querySelector(".btnShuffleQueue")?.classList.contains("buttonActive")??!1}),events:{setState:e=>{switch(e){case o.STOPPED:case o.PAUSED:d(G()?.pause)();break;case o.PLAYING:d(G()?.play)()}},skipPrevious:()=>{const t=document.querySelector(".btnPreviousTrack");if(!t)throw new e;t.click()},skipNext:()=>{const t=document.querySelector(".btnNextTrack");if(!t)throw new e;t.click()},setPosition:e=>d(G()).currentTime=e,setVolume:e=>{const t=d(G());t.muted=!1,t.volume=(e/100)**3},setRating:t=>{p(K,t,{toggleLike:()=>{const t=document.querySelector(".nowPlayingBarUserDataButtons > button[data-isfavorite]");if(!t)throw new e;t.click()}})},setRepeat:t=>{const o=K.info.repeat();if(o===t)return;const n=document.querySelector(".toggleRepeatButton");if(!n)throw new e;f(n,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},o,t)},setShuffle:t=>{if(K.info.shuffle()===t)return;const o=document.querySelector(".");if(!o)throw new e;o.click()}},controls:()=>b(K,{ratingSystem:n.LIKE,availableRepeat:r.NONE|r.ALL|r.ONE})},z=K,W=()=>document.querySelector("#video-player")||document.querySelector("#injected-channel-player video, #video-holder video"),X={debug:{getPlayer:W,live:v=>!!v&&(!isFinite(v.duration)||v.duration>=1e9),user:()=>document.querySelector('[data-testid="channel-username"]')?.innerText||document.querySelector(".stream-username > span")?.innerText||"",esc:s=>s.replace(/["\\]/g,"\\$&")},init:null,ready:()=>!!W(),info:m({name:()=>"Kick",title:()=>{const t=document.querySelector('[data-testid="livestream-title"], [data-testid="video-title"], .stream-title');return t?.getAttribute("title")||t?.innerText||X.debug.user()},artist:()=>X.debug.user(),album:()=>{let p=document.querySelector('[data-testid="livestream-title"]');for(let k=0;p&&k<6;k++,p=p.parentElement){const a=p.querySelector('a[href^="/category/"]');if(a)return a.innerText}return""},cover:()=>{const u=X.debug.user();return(u?document.querySelector(`img[alt="${X.debug.esc(u)}" i]`)?.src:"")||document.querySelector("#main-view .profile-picture > img")?.src||""},state:()=>{const v=W();return v?v.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>{const v=W();return!v||X.debug.live(v)?0:v.currentTime},duration:()=>{const v=W();return!v||X.debug.live(v)?0:v.duration},volume:()=>{const v=W();return!v||v.muted?0:100*v.volume},rating:()=>0,repeat:()=>W()?.loop?r.ONE:r.NONE,shuffle:()=>!1}),events:{setState:s=>{const v=d(W());s===o.PLAYING?v.play():v.pause()},skipPrevious:null,skipNext:null,setPosition:p=>{const v=d(W());if(X.debug.live(v))throw new e;v.currentTime=p},setVolume:x=>{const v=d(W());_wnpLiveVol(v,x,_wnpKickApi(v))},setRating:null,setRepeat:x=>{d(W()).loop=x===r.ONE},setShuffle:null},controls:()=>{const v=W();return b(X,{availableRepeat:r.NONE|r.ONE,canSetPosition:!!v&&!X.debug.live(v)})}},F=X,H=()=>document.querySelector("audio");function j(e,t,o,n){const r=t[o],a=t[n],i=Object.entries(t).length,s=(a-r+i)%i;let l=0;const u=()=>{l<s&&(e.click(),l++,setTimeout(u,100))};u()}const $={debug:{getPlayer:H,setMode:j},init:null,ready:()=>!!navigator.mediaSession.metadata&&!!document.querySelector("audio"),info:m({name:()=>"Navidrome",title:()=>navigator.mediaSession.metadata?.title??"",artist:()=>navigator.mediaSession.metadata?.artist??"",album:()=>navigator.mediaSession.metadata?.album??"",cover:()=>i(),state:()=>{const e=H();return e?e.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>H()?.currentTime??0,duration:()=>H()?.duration??0,volume:()=>100*(H()?.volume??1),rating:()=>{const e=document.querySelector(".player-content > button path");return"M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"===e?.getAttribute("d")?5:0},repeat:()=>{const e=document.querySelector(".group.loop-btn svg path");return"M4 15h16v-2H4v2zm0 4h16v-2H4v2zm0-8h16V9H4v2zm0-6v2h16V5H4z"===e?.getAttribute("d")?r.NONE:"M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"===e?.getAttribute("d")?r.ALL:"M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z"===e?.getAttribute("d")?r.ONE:r.NONE},shuffle:()=>{const e=document.querySelector(".group.loop-btn svg path");return"M4 9h3.5c.736 0 1.393.391 1.851 1.001.325-.604.729-1.163 1.191-1.662-.803-.823-1.866-1.339-3.042-1.339h-3.5c-.553 0-1 .448-1 1s.447 1 1 1zM11.685 12.111c.551-1.657 2.256-3.111 3.649-3.111h1.838l-1.293 1.293c-.391.391-.391 1.023 0 1.414.195.195.451.293.707.293s.512-.098.707-.293l3.707-3.707-3.707-3.707c-.391-.391-1.023-.391-1.414 0s-.391 1.023 0 1.414l1.293 1.293h-1.838c-2.274 0-4.711 1.967-5.547 4.479l-.472 1.411c-.641 1.926-2.072 3.11-2.815 3.11h-2.5c-.553 0-1 .448-1 1s.447 1 1 1h2.5c1.837 0 3.863-1.925 4.713-4.479l.472-1.41zM15.879 13.293c-.391.391-.391 1.023 0 1.414l1.293 1.293h-2.338c-1.268 0-2.33-.891-2.691-2.108-.256.75-.627 1.499-1.09 2.185.886 1.162 2.243 1.923 3.781 1.923h2.338l-1.293 1.293c-.391.391-.391 1.023 0 1.414.195.195.451.293.707.293s.512-.098.707-.293l3.707-3.707-3.707-3.707c-.391-.391-1.023-.391-1.414 0z"===e?.getAttribute("d")}}),events:{setState:e=>{switch(e){case o.STOPPED:case o.PAUSED:d(H()?.pause)();break;case o.PLAYING:d(H()?.play)()}},skipPrevious:()=>{const t=document.querySelector(".group.prev-audio");if(!t)throw new e;t.click()},skipNext:()=>{const t=document.querySelector(".group.next-audio");if(!t)throw new e;t.click()},setPosition:e=>d(H()).currentTime=e,setVolume:e=>{const t=d(H());t.muted=!1,t.volume=e/100},setRating:t=>{p($,t,{toggleLike:()=>{const t=document.querySelector(".player-content > button");if(!t)throw new e;t.click()}})},setRepeat:t=>{const o=document.querySelector(".group.loop-btn");if(!o)throw new e;const n=$.info.repeat();j(o,{0:0,1:1,2:2,3:3},$.info.shuffle()?3:n===r.ONE?2:n===r.ALL?1:0,t===r.ONE?2:t===r.ALL?1:0)},setShuffle:t=>{const o=document.querySelector(".group.loop-btn");if(!o)throw new e;const n=$.info.repeat();j(o,{0:0,1:1,2:2,3:3},$.info.shuffle()?3:n===r.ONE?2:n===r.ALL?1:0,t?3:0)}},controls:()=>b($,{ratingSystem:n.LIKE,availableRepeat:r.NONE|r.ALL|r.ONE})},Q=$,J={getContext:()=>window?.netflix?.appContext,getAPI:()=>J.getContext().getState?.()?.playerApp?.getAPI?.(),getSessionId:()=>{let e=null;for(const t of J.getAPI()?.videoPlayer?.getAllPlayerSessionIds?.()??[])if(t.startsWith("watch-")){e=t;break}return e},getPlayer:()=>J.getAPI()?.videoPlayer?.getVideoPlayerBySessionId?.(J.getSessionId()),getMetadata:()=>{try{return Object.values(J.getContext()?.getPlayerApp?.()?.getState?.()?.videoPlayer?.videoMetadata).find((e=>"_video"in e))}catch{return null}},getSeasonData:()=>{const e=J.getMetadata()?._metadata?.video;if(e?.seasons){const t=t=>[...t?.episodes].find((t=>t?.id===e?.currentEpisode)),o=[...e?.seasons].find(t);return{type:e?.type,title:e?.title,episode:t(o),season:o,seasons:e?.seasons}}return{type:e?.type,title:e?.title,episode:null,season:null,seasons:[]}},getNavData:()=>{const e=J.getSeasonData();if(e?.season){const{episodes:t,seq:o}=e.season,n=[...e.seasons],r=[...t].findIndex((t=>t.id===e.episode.id)),a=[...t][r].id;let i,s;if(r>0)i=[...t][r-1]?.id;else if(o>1){const e=[...n[o-2].episodes];i=e[e.length-1]?.id}return s=r===t.length-1&&o<n.length?[...n[o].episodes][0]?.id:[...t][r+1]?.id,{prevId:i,currId:a,nextId:s}}return{}},getInfo:()=>({seasonData:J.getSeasonData(),navData:J.getNavData(),metadata:J.getMetadata(),isPlayerReady:J.getPlayer()?.isReady?.()||!1})},Z={debug:{Utils:J},init:null,ready:()=>!!document.querySelector("video")?.duration,info:m({name:()=>"Netflix",title:()=>{const e=J.getInfo()?.seasonData;if(e){if("show"===e.type&&e.episode.title){let{title:t}=e.episode;return e.season&&[...e.season.episodes].length>1&&e.season.shortName&&(t+=` (${e.season.shortName}E${e.episode.seq})`),String(t)}return String(e.title)}return""},artist:()=>{const e=J.getInfo()?.seasonData;return e&&"show"===e.type&&e.episode.title?String(e.title):"Netflix"},album:()=>{const e=J.getInfo()?.seasonData;return e&&"show"===e.type&&e.episode.title&&e.season.longName?String(e.season.longName):"Netflix"},cover:()=>{if(J.getInfo()?.metadata._metadata.video){const{artwork:e,boxart:t,storyart:o}=J.getInfo().metadata._metadata.video;let n;return n=e.length>0?e:o.length>0?o:t,n=[...n].reduce(((e,t)=>e.w*e.h>t.w*t.h?e:t)),String(n.url)||""}return""},state:()=>{const e=document.querySelector("video");return e?e.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>document.querySelector("video")?.currentTime??0,duration:()=>document.querySelector("video")?.duration??0,volume:()=>{const e=document.querySelector("video");return e?e.muted?0:100*e.volume:100},rating:()=>0,repeat:()=>r.NONE,shuffle:()=>!1}),events:{setState:t=>{const n=document.querySelector("video");if(!n)throw new e;switch(t){case o.STOPPED:case o.PAUSED:n.pause();break;case o.PLAYING:n.play()}},skipPrevious:()=>{const t=J.getInfo()?.navData;if(!t?.prevId||!t?.currId)throw new e;window.location.href=window.location.href.replace(t.currId,t.prevId)},skipNext:()=>{const t=J.getInfo()?.navData;if(!t?.nextId||!t?.currId)throw new e;window.location.href=window.location.href.replace(t.currId,t.nextId)},setPosition:t=>{const o=J.getPlayer()?.seek;if("function"!=typeof o)throw new e;o(1e3*t)},setVolume:t=>{const o=document.querySelector("video");if(!o)throw new e;o.muted=!1,o.volume=t/100},setRating:null,setRepeat:null,setShuffle:null},controls:()=>b(Z,{canSkipPrevious:(()=>{const e=J.getInfo()?.navData;return!!e?.prevId&&!!e?.currId})(),canSkipNext:(()=>{const e=J.getInfo()?.navData;return!!e?.nextId&&!!e?.currId})()})},ee=Z,te={debug:{},init:null,ready:()=>!!document.querySelector(".Tuner__Audio__TrackDetail__title")&&!!document.querySelectorAll(".VolumeDurationControl__Duration span")[2],info:m({name:()=>"Pandora",title:()=>document.querySelector(".Tuner__Audio__TrackDetail__title")?.innerText??"",artist:()=>document.querySelector(".Tuner__Audio__TrackDetail__artist")?.innerText??"",album:()=>{const e=document.querySelector(".nowPlayingTopInfo__current__albumName")?.innerText;if(e)return e;const t=document.querySelector("Tuner__Audio__TrackDetail__title")?.href;return t?s(t.replace("://www.pandora.com/artist/","").split("/")[1].replaceAll("-"," ")):""},cover:()=>{const e=document.querySelector(".nowPlayingTopInfo__artContainer__art img")?.src;if(e)return e;const t=document.querySelector(".ImageLoader img, .nowPlayingTopInfo__artContainer img");return t?`${t.src.split("/").slice(0,-1).join("/")}/500W_500H.jpg`:""},state:()=>{if(document.querySelector(".StillListeningBody"))return o.STOPPED;const e=document.querySelector(".PlayButton__Icon path");return e?e.getAttribute("d")?.includes("22.5v-21l16.5")?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>l(document.querySelector("VolumeDurationControl__Duration span")?.innerText??"0"),duration:()=>l(document.querySelectorAll("VolumeDurationControl__Duration span")[2]?.innerText??"0"),volume:()=>100,rating:()=>"true"===document.querySelector(".ThumbsUpButton")?.getAttribute("aria-checked")?5:"true"===document.querySelector(".ThumbsDownButton")?.getAttribute("aria-checked")?1:0,repeat:()=>{const e=document.querySelector(".RepeatButton")?.getAttribute("aria-checked");return"true"===e?r.ALL:"mixed"===e?r.ONE:r.NONE},shuffle:()=>"true"===document.querySelector(".ShuffleButton")?.getAttribute("aria-checked")}),events:{setState:e=>{const t=document.querySelector(".PlayButton");if(!t)throw new Event("Failed to find button");y(t,te.info.state(),e)},skipPrevious:()=>{const t=document.querySelector(".ReplayButton, .Tuner__Control__SkipBack__Button");if(!t)throw new e;t.click()},skipNext:()=>{const t=document.querySelector(".SkipButton, .Tuner__Control__SkipForward__Button");if(!t)throw new e;t.click()},setPosition:t=>{const o=h(te,t),n=document.querySelector(".TunerProgress__HitBox");if(!n)throw new e;const r=n.getBoundingClientRect(),a=o*r.width;n.dispatchEvent(new MouseEvent("mousedown",{view:window,bubbles:!0,cancelable:!0,clientX:r.left+a,clientY:r.top+r.height/2})),n.dispatchEvent(new MouseEvent("mouseup",{view:window,bubbles:!0,cancelable:!0,clientX:r.left+a,clientY:r.top+r.height/2}))},setVolume:null,setRating:t=>{S(te,t,{toggleLike:()=>{const t=document.querySelector(".ThumbsUpButton");if(!t)throw new e;t.click()},toggleDislike:()=>{const t=document.querySelector(".ThumbsDownButton");if(!t)throw new e;t.click()}})},setRepeat:t=>{const o=document.querySelector(".RepeatButton");if(!o)throw new e;f(o,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},te.info.repeat(),t)},setShuffle:t=>{if(te.info.shuffle()===t)return;const o=document.querySelector(".ShuffleButton");if(!o)throw new e;o.click()}},controls:()=>b(te,{ratingSystem:n.LIKE_DISLIKE,availableRepeat:r.NONE|r.ALL|r.ONE})},oe=te;function ne(e){e.dispatchEvent(new MouseEvent("mousedown",{view:window,bubbles:!0,cancelable:!0,clientX:0,clientY:0})),e.dispatchEvent(new MouseEvent("mouseup",{view:window,bubbles:!0,cancelable:!0,clientX:0,clientY:0}))}const re={debug:{clickButton:ne},init:null,ready:()=>(document.querySelector("video")?.duration||0)>0,info:m({name:()=>"Plex",title:()=>document.querySelector('[class*="MetadataPosterTitle-title"]')?.innerText??"",artist:()=>document.querySelector('[data-testid="metadataYear"]')?.innerText??"",album:()=>"",cover:()=>i(),state:()=>{const e=document.querySelector("video");return e?e.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>document.querySelector("video")?.currentTime??0,duration:()=>document.querySelector("video")?.duration??0,volume:()=>100*(document.querySelector("video")?.volume??1),rating:()=>0,repeat:()=>{const e=document.querySelector('button[data-testid="repeatButton"], button[data-testid="repeatOneButton"]');return e?.className.includes("Active")?"repeatButton"===e.getAttribute("data-testid")?r.ALL:r.ONE:r.NONE},shuffle:()=>document.querySelector('button[data-testid="shuffleButton"]')?.className.includes("Active")??!1}),events:{setState:t=>{const o=document.querySelector('button[data-testid="pauseButton"], button[data-testid="resumeButton"], button[data-testid="closeButton"]');if(!o)throw new e;y(o,re.info.state(),t)},skipPrevious:()=>{const t=document.querySelector('button[data-testid="previousButton"]');if(!t)throw new e;ne(t)},skipNext:()=>{const t=document.querySelector('button[data-testid="nextButton"]');if(!t)throw new e;ne(t)},setPosition:t=>{const o=document.querySelector("video");if(!o)throw new e;o.currentTime=t},setVolume:t=>{const o=document.querySelector("video");if(!o)throw new e;o.muted=!1,o.volume=t/100},setRating:null,setRepeat:null,setShuffle:t=>{if(re.info.shuffle()===t)return;const o=document.querySelector('button[data-testid="shuffleButton"]');if(!o)throw new e;ne(o)}},controls:()=>b(re,{availableRepeat:r.NONE|r.ALL|r.ONE,canSkipPrevious:g(document.querySelector('button[data-testid="previousButton"')),canSkipNext:g(document.querySelector('button[data-testid="nextButton"'))})},ae=re;let ie=0,se=Date.now()/1e3;function le(){if(ue.info.state()!==o.PLAYING)return se=Date.now()/1e3,ie;const e=Date.now()/1e3,t=Math.floor(e-se);return t>0&&(ie+=t,se=e),ie}const ue={debug:{getElapsedTime:le},init:null,ready:()=>!!navigator.mediaSession.metadata,info:m({name:()=>"Radio Addict",title:()=>document.querySelector(".player-infos li")?.innerText??"",artist:()=>document.querySelector(".player-infos li")?.innerText??"",album:()=>"",cover:()=>i(),state:()=>{const e=document.querySelector(".player-playpause i");return e?e.classList.contains("bi-pause-circle")?o.PLAYING:o.PAUSED:o.STOPPED},position:()=>le(),duration:()=>le(),volume:()=>document.querySelector(".player-muted")?0:100,rating:()=>document.querySelector(".player-favorite")?.classList.contains("player-favorite-added")?5:0,repeat:()=>r.NONE,shuffle:()=>!1}),events:{setState:e=>{const t=document.querySelector(".player-playpause");if(!t)throw new Event("Failed to find button");y(t,ue.info.state(),e)},skipPrevious:()=>{const t=document.querySelector(".player-radio-previous");if(!t)throw new e;t.click()},skipNext:()=>{const t=document.querySelector(".player-radio-previous");if(!t)throw new e;t.click()},setPosition:null,setVolume:t=>{const o=ue.info.volume();if(0===o&&t>0||100===o&&t<100){const t=document.querySelector(".player-sound");if(!t)throw new e;t.click()}},setRating:t=>{p(ue,t,{toggleLike:()=>{const t=document.querySelector(".player-favorite");if(!t)throw new e;t.click()}})},setRepeat:null,setShuffle:null},controls:()=>b(ue)},ce=ue,de={debug:{},init:null,ready:()=>!!navigator.mediaSession.metadata,info:m({name:()=>"SoundCloud",title:()=>navigator.mediaSession.metadata?.title??"",artist:()=>navigator.mediaSession.metadata?.artist??"",album:()=>navigator.mediaSession.metadata?.album??"",cover:()=>i(),state:()=>"playing"===navigator.mediaSession.playbackState?o.PLAYING:o.PAUSED,position:()=>l(document.querySelectorAll(".playbackTimeline__timePassed > span")[1]?.innerText??"0"),duration:()=>l(document.querySelectorAll(".playbackTimeline__duration > span")[1]?.innerText??"0"),volume:()=>{const e=document.querySelector(".volume__sliderProgress")?.getBoundingClientRect().height,t=document.querySelector(".volume__sliderBackground")?.getBoundingClientRect().height;return e&&t?e/t*100:100},rating:()=>document.querySelector(".playbackSoundBadge__like")?.className.includes("selected")?5:0,repeat:()=>document.querySelector(".m-one")?r.ONE:document.querySelector(".m-all")?r.ALL:r.NONE,shuffle:()=>{const o=document.querySelector('.shuffleControl, button[class*="shuffle" i], button[aria-label*="Shuffle" i], button[title*="Shuffle" i]');return !!(o&&(o.classList.contains("m-shuffling")||o.classList.contains("sc-button-selected")||"true"===o.getAttribute("aria-pressed")||String(o.className||"").includes("shuffling")))}}),events:{setState:e=>{const t=document.querySelector(".playControl");if(!t)throw new Event("Failed to find button");y(t,de.info.state(),e)},skipPrevious:()=>{const t=document.querySelector(".skipControl__previous");if(!t)throw new e;t.click()},skipNext:()=>{const t=document.querySelector(".skipControl__next");if(!t)throw new e;t.click()},setPosition:t=>{const o=h(de,t),n=document.querySelector(".playbackTimeline__progressWrapper");if(!n)throw new e;const r=n.getBoundingClientRect(),a=o*r.width;n.dispatchEvent(new MouseEvent("mousedown",{view:window,bubbles:!0,cancelable:!0,clientX:r.left+a,clientY:r.top+r.height/2})),n.dispatchEvent(new MouseEvent("mouseup",{view:window,bubbles:!0,cancelable:!0,clientX:r.left+a,clientY:r.top+r.height/2}))},setVolume:t=>{const o=document.querySelector(".volume");if(!o)throw new e;o.dispatchEvent(new MouseEvent("mouseover",{view:window,bubbles:!0,cancelable:!0,clientX:0,clientY:0})),o.dispatchEvent(new MouseEvent("mousemove",{view:window,bubbles:!0,cancelable:!0,clientX:0,clientY:0}));let n=0,r=t/100;const a=setInterval((()=>{const t=document.querySelector(".volume.expanded.hover");if(!t)throw new e;if(t){clearInterval(a);const t=document.querySelector(".volume__sliderBackground");if(!t)throw new e;const o=t.getBoundingClientRect();r*=o.height,t.dispatchEvent(new MouseEvent("mousedown",{view:window,bubbles:!0,cancelable:!0,clientX:o.left+o.width/2,clientY:o.bottom-r+5})),t.dispatchEvent(new MouseEvent("mouseup",{view:window,bubbles:!0,cancelable:!0,clientX:o.left+o.width/2,clientY:o.bottom-r+5}));const n=document.querySelector(".volume");if(!n)throw new e;n.dispatchEvent(new MouseEvent("mouseout",{view:window,bubbles:!0,cancelable:!0,clientX:0,clientY:0}))}else if(n+=1,n>10)throw clearInterval(a),new e}),25)},setRating:t=>{p(de,t,{toggleLike:()=>{const t=document.querySelector(".playbackSoundBadge__like");if(!t)throw new e;t.click()}})},setRepeat:t=>{const o=de.info.repeat();if(o===t)return;const n=document.querySelector(".repeatControl");if(!n)throw new e;f(n,{[r.NONE]:0,[r.ALL]:2,[r.ONE]:1},o,t)},setShuffle:t=>{if(de.info.shuffle()===t)return;const o=document.querySelector('.shuffleControl, button[class*="shuffle" i], button[aria-label*="Shuffle" i], button[title*="Shuffle" i]');if(!o)throw new e;o.click()}},controls:()=>b(de,{ratingSystem:n.LIKE,availableRepeat:r.NONE|r.ALL|r.ONE,canSkipPrevious:g(document.querySelector(".skipControl__previous")),canSkipNext:g(document.querySelector(".skipControl__next"))})},me=de;let pe=null,_spToken="",_spTokenTs=0,_spClientToken="",_spUserId="",_spLikedUriSet=new Set();
if("open.spotify.com"===location.hostname){
  try{
    const _spGrabHeaders=h=>{
      if(!h)return;
      const check=(k,v)=>{
        const kl=String(k||"").toLowerCase(),val=String(v||"").trim();
        if("authorization"===kl&&/^Bearer\s+\S{20,}/i.test(val)){_spToken=val.replace(/^Bearer\s+/i,"").trim();_spTokenTs=Date.now()}
        else if("client-token"===kl&&val.length>10){_spClientToken=val}
      };
      if(h instanceof Headers){h.forEach((v,k)=>check(k,v))}
      else if(Array.isArray(h)){for(const p of h)if(Array.isArray(p)&&p.length>=2)check(p[0],p[1])}
      else if("object"===typeof h){for(const k of Object.keys(h))check(k,h[k])}
    };
    const _origF=window.fetch;
    if("function"===typeof _origF){
      window.fetch=function(input,init){
        try{
          const u="string"===typeof input?input:(input?.url||"");
          if(u.includes("spotify.com")){
            if(input?.headers)_spGrabHeaders(input.headers);
            if(init?.headers)_spGrabHeaders(init.headers);
          }
        }catch{}
        return _origF.apply(this,arguments);
      };
    }
    const _xhrH=XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader=function(k,v){
      try{
        const kl=String(k||"").toLowerCase(),val=String(v||"").trim();
        if("authorization"===kl&&/^Bearer\s+\S{20,}/i.test(val)){_spToken=val.replace(/^Bearer\s+/i,"").trim();_spTokenTs=Date.now()}
        else if("client-token"===kl&&val.length>10){_spClientToken=val}
      }catch{}
      return _xhrH.apply(this,arguments);
    };
  }catch{}
  setTimeout(()=>{
    try{
      const raw=sessionStorage.getItem("_wnp_sp_autoplay");
      if(!raw)return;
      const obj=JSON.parse(raw);
      if(!obj||Date.now()-(obj.ts||0)>20000){sessionStorage.removeItem("_wnp_sp_autoplay");return}
      let tries=0;
      const tm=setInterval(()=>{
        tries++;
        if(tries>32){clearInterval(tm);sessionStorage.removeItem("_wnp_sp_autoplay");return}
        const btn=document.querySelector('[data-testid="action-bar-row"] [data-testid="play-button"], main [data-testid="play-button"]');
        if(btn&&btn.offsetParent!==null){
          clearInterval(tm);
          sessionStorage.removeItem("_wnp_sp_autoplay");
          const lbl=String(btn.getAttribute("aria-label")||"");
          if(!/pause|wstrzymaj|pauza/i.test(lbl))btn.click();
        }
      },300);
    }catch{}
  },400);
}
function _spImgUrl(u){
  if(!u||typeof u!=="string")return"";
  let s=u.trim();
  if(s.startsWith("spotify:image:"))return"https://i.scdn.co/image/"+s.slice(14);
  if(s.startsWith("//"))s="https:"+s;
  return s.startsWith("http")?s:"";
}
function _spPickImg(imgs,wantBig=!1){
  if(!Array.isArray(imgs)||!imgs.length)return"";
  const mapped=imgs.map(x=>({url:_spImgUrl(typeof x==="string"?x:x?.url),w:Number(x?.width||x?.maxWidth||0)})).filter(x=>x.url);
  if(!mapped.length)return"";
  if(wantBig){
    mapped.sort((a,b)=>b.w-a.w);
    return mapped[0].url;
  }
  const mid=mapped.find(x=>x.w>=120&&x.w<=400)||mapped.find(x=>x.w>=64)||mapped[mapped.length-1];
  return mid.url;
}
function _spFmtMs(ms){
  const sec=Math.floor((Number(ms)||0)/1000);
  if(!isFinite(sec)||sec<=0)return"";
  const m=Math.floor(sec/60),s=sec%60;
  return m<60?`${m}:${String(s).padStart(2,"0")}`:`${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}
function Se(){
  if(pe?.PlayerAPI)return pe;
  try{
    const root=document.querySelector("#main")||document.body?.firstElementChild;
    if(!root)return pe;
    let start=null;
    for(const k of Object.keys(root)){
      if(k.startsWith("__reactContainer")||k.startsWith("__reactFiber")){start=root[k];break}
    }
    if(!start)return pe;
    const stack=[start];
    let platform=null,steps=0;
    while(stack.length&&steps<2800){
      steps++;
      const cur=stack.pop();
      if(!cur||typeof cur!=="object")continue;
      const cand=cur.pendingProps?.platform||cur.memoizedProps?.platform||cur.stateNode?.platform;
      if(cand&&typeof cand.getRegistry==="function"){platform=cand;break}
      if(cur.sibling)stack.push(cur.sibling);
      if(cur.child)stack.push(cur.child);
    }
    if(!platform)return pe;
    const e={};
    const mp=platform.getRegistry()?._map;
    if(mp&&typeof mp.forEach==="function"){
      mp.forEach((v,k)=>{
        const nm=k?.description||String(k||"");
        if(nm&&v?.instance)e[nm]=v.instance;
      });
    }
    if(platform.History&&!e.History)e.History=platform.History;
    if(e.PlayerAPI){pe=e;return pe}
    return Object.keys(e).length?e:pe;
  }catch{return pe}
}
async function _spEnsureToken(){
  if(_spToken&&Date.now()-_spTokenTs<2700000)return _spToken;
  try{
    const authApi=Se()?.AuthorizationAPI;
    const t1=authApi?.getState?.()?.token?.accessToken||authApi?._state?.token?.accessToken;
    if(t1){_spToken=t1;_spTokenTs=Date.now();return _spToken}
    if(typeof authApi?._tokenProvider?.getToken==="function"){
      const r=await authApi._tokenProvider.getToken();
      if(r?.accessToken){_spToken=r.accessToken;_spTokenTs=Date.now();return _spToken}
    }
  }catch{}
  try{
    const el=document.querySelector("script#session");
    if(el?.textContent){
      const j=JSON.parse(el.textContent);
      if(j?.accessToken){_spToken=j.accessToken;_spTokenTs=Date.now();return _spToken}
    }
  }catch{}
  return _spToken;
}
async function _spApi(path,method="GET",body=null,timeoutMs=7500){
  const tok=await _spEnsureToken();
  if(!tok)return null;
  const url=path.startsWith("http")?path:"https://api.spotify.com/v1"+path;
  const headers={Authorization:"Bearer "+tok,Accept:"application/json"};
  if(_spClientToken)headers["client-token"]=_spClientToken;
  if(body!==null)headers["Content-Type"]="application/json";
  const ac=new AbortController();
  const tm=setTimeout(()=>{try{ac.abort()}catch{}},timeoutMs);
  try{
    const res=await fetch(url,{method,headers,body:body!==null?JSON.stringify(body):void 0,signal:ac.signal});
    if(res.status===401){_spToken="";_spTokenTs=0;return null}
    if(res.status===204)return{ok:!0};
    if(!res.ok)return null;
    const txt=await res.text();
    if(!txt)return{ok:!0};
    try{return JSON.parse(txt)}catch{return{ok:!0}}
  }catch{return null}
  finally{clearTimeout(tm)}
}
async function _spGetUserId(){
  if(_spUserId)return _spUserId;
  try{
    const s=Se();
    const u=s?.SessionAPI?._session?.username||s?.UserAPI?._user?.username||s?.SessionAPI?.getSession?.()?.username;
    if(u){_spUserId=String(u);return _spUserId}
  }catch{}
  try{
    const ctx=Se()?.PlayerAPI?._state?.context?.uri||"";
    const m=ctx.match(/^spotify:user:([^:]+):/);
    if(m){_spUserId=m[1];return _spUserId}
  }catch{}
  try{
    const me=await _spApi("/me","GET",null,5000);
    if(me?.id){_spUserId=String(me.id);return _spUserId}
  }catch{}
  return"";
}
function _spClickBar(el,frac){
  if(!el)return!1;
  const r=el.getBoundingClientRect();
  if(!r||r.width<=0)return!1;
  const x=r.left+Math.max(0,Math.min(1,frac))*r.width,y=r.top+r.height/2;
  const opts={view:window,bubbles:!0,cancelable:!0,clientX:x,clientY:y,button:0,buttons:1};
  try{el.dispatchEvent(new PointerEvent("pointerdown",opts))}catch{}
  el.dispatchEvent(new MouseEvent("mousedown",opts));
  try{el.dispatchEvent(new PointerEvent("pointerup",{...opts,buttons:0}))}catch{}
  el.dispatchEvent(new MouseEvent("mouseup",{...opts,buttons:0}));
  el.dispatchEvent(new MouseEvent("click",{...opts,buttons:0}));
  return!0;
}
function _spLikeBtn(){
  return document.querySelector('[data-testid="now-playing-widget"] [data-testid="add-button"], [data-testid="now-playing-bar"] button[data-testid="add-button"], [data-testid="now-playing-widget"] button[aria-label*="polubion" i], [data-testid="now-playing-widget"] button[aria-label*="Liked Songs" i], [data-testid="now-playing-widget"] button[aria-label*="Save to" i], [data-testid="now-playing-widget"] button[aria-label*="Zapisz" i]');
}
const fe={
  debug:{getSpotify:Se},
  init:null,
  ready:()=>!!(Se()?.PlayerAPI?._state?.item||document.querySelector('[data-testid="now-playing-widget"], [data-testid="control-button-playpause"], footer[data-testid="now-playing-bar"]')||navigator.mediaSession?.metadata?.title),
  info:m({
    name:()=>"Spotify",
    title:()=>{
      const st=Se()?.PlayerAPI?._state?.item;
      if(st?.name)return st.name;
      if(navigator.mediaSession?.metadata?.title)return navigator.mediaSession.metadata.title;
      return document.querySelector('[data-testid="context-item-link"], [data-testid="now-playing-widget"] a[href*="/track/"], [data-testid="now-playing-widget"] a[href*="/episode/"]')?.textContent?.trim()||"";
    },
    artist:()=>{
      const arts=Se()?.PlayerAPI?._state?.item?.artists;
      if(Array.isArray(arts)&&arts.length){
        const a=arts.map(x=>x?.name).filter(Boolean).join(", ");
        if(a)return a;
      }
      if(navigator.mediaSession?.metadata?.artist)return navigator.mediaSession.metadata.artist;
      const domA=Array.from(document.querySelectorAll('[data-testid="context-item-info-artist"], [data-testid="context-item-info-subtitles"] a')).map(x=>x.textContent?.trim()).filter(Boolean).join(", ");
      return domA||"";
    },
    album:()=>Se()?.PlayerAPI?._state?.item?.album?.name||navigator.mediaSession?.metadata?.album||"",
    cover:()=>{
      const ms=i();
      if(ms)return ms;
      const it=Se()?.PlayerAPI?._state?.item;
      const c1=_spPickImg(it?.images||it?.album?.images,!0)||_spImgUrl(it?.metadata?.image_xlarge_url||it?.metadata?.image_large_url||it?.metadata?.image_url);
      if(c1)return c1;
      const img=document.querySelector('[data-testid="now-playing-widget"] img[src*="scdn.co"], [data-testid="cover-art-image"]');
      return img?.src||"";
    },
    state:()=>{
      const st=Se()?.PlayerAPI?._state;
      if(st&&typeof st.isPaused==="boolean")return st.isPaused?o.PAUSED:o.PLAYING;
      if("playing"===navigator.mediaSession?.playbackState)return o.PLAYING;
      if("paused"===navigator.mediaSession?.playbackState)return o.PAUSED;
      const btn=document.querySelector('[data-testid="control-button-playpause"]');
      if(btn){
        const lbl=String(btn.getAttribute("aria-label")||"");
        if(/pause|wstrzymaj|pauza/i.test(lbl))return o.PLAYING;
        if(fe.info.title())return o.PAUSED;
      }
      return fe.info.title()?o.PAUSED:o.STOPPED;
    },
    position:()=>{
      const st=Se()?.PlayerAPI?._state;
      if(st&&typeof st.positionAsOfTimestamp==="number"){
        const ms=st.isPaused?st.positionAsOfTimestamp:(Date.now()-(st.timestamp||Date.now())+st.positionAsOfTimestamp);
        const dur=fe.info.duration();
        const sec=Math.max(0,Math.floor(ms/1000));
        return dur>0?Math.min(sec,dur):sec;
      }
      const txt=document.querySelector('[data-testid="playback-position"]')?.textContent?.trim();
      return txt?l(txt):0;
    },
    duration:()=>{
      const st=Se()?.PlayerAPI?._state;
      const rawMs=Number(st?.duration||st?.item?.duration?.milliseconds||0);
      if(rawMs>0)return rawMs>1000?Math.round(rawMs/1000):Math.round(rawMs);
      const txt=document.querySelector('[data-testid="playback-duration"]')?.textContent?.trim();
      return txt?l(txt):0;
    },
    volume:()=>{
      const pb=Se()?.PlaybackAPI;
      if(typeof pb?._volume==="number"&&isFinite(pb._volume)){
        return pb._volume<=1?Math.round(pb._volume*100):Math.round(pb._volume);
      }
      const inp=document.querySelector('[data-testid="volume-bar"] input[type="range"]');
      if(inp){
        const v=Number(inp.value);
        if(isFinite(v))return v<=1&&Number(inp.max||1)<=1?Math.round(v*100):Math.round(v);
      }
      const mute=document.querySelector('[data-testid="volume-bar-toggle-mute-button"]');
      if(mute&&/unmute|wyłącz wyciszenie/i.test(String(mute.getAttribute("aria-label")||"")))return 0;
      return 100;
    },
    rating:()=>{
      const st=Se()?.PlayerAPI?._state;
      const meta=st?.item?.metadata?.["collection.in_collection"];
      if("true"===meta)return 5;
      const btn=_spLikeBtn();
      if(btn){
        if("true"===btn.getAttribute("aria-checked")||"true"===btn.getAttribute("aria-pressed"))return 5;
        const lbl=String(btn.getAttribute("aria-label")||"");
        if(/remove from|usuń z|zapisano|dodano do polubion|in your library|w bibliotece/i.test(lbl))return 5;
      }
      const uri=st?.item?.uri;
      if(uri&&_spLikedUriSet.has(uri))return 5;
      return 0;
    },
    repeat:()=>{
      const st=Se()?.PlayerAPI?._state;
      if(st&&typeof st.repeat==="number"){
        if(1===st.repeat)return r.ALL;
        if(2===st.repeat)return r.ONE;
        return r.NONE;
      }
      const ac=document.querySelector('[data-testid="control-button-repeat"]')?.getAttribute("aria-checked");
      return"true"===ac?r.ALL:"mixed"===ac?r.ONE:r.NONE;
    },
    shuffle:()=>{
      const st=Se()?.PlayerAPI?._state;
      if(st&&typeof st.shuffle==="boolean")return st.shuffle;
      const b=document.querySelector('[data-testid="control-button-shuffle"]');
      return!!b&&("true"===b.getAttribute("aria-checked")||"true"===b.getAttribute("aria-pressed"));
    }
  }),
  events:{
    setState:t=>{
      const api=Se()?.PlayerAPI;
      const wantPlay=t===o.PLAYING;
      if(api){
        try{
          if(wantPlay&&typeof api.resume==="function"){api.resume();return}
          if(!wantPlay&&typeof api.pause==="function"){api.pause();return}
        }catch{}
      }
      const btn=document.querySelector('[data-testid="control-button-playpause"]');
      if(!btn)throw new e;
      y(btn,fe.info.state(),t);
    },
    skipPrevious:()=>{
      const api=Se()?.PlayerAPI;
      if(typeof api?.skipToPrevious==="function"){try{api.skipToPrevious();return}catch{}}
      const btn=document.querySelector('[data-testid="control-button-skip-back"]');
      if(!btn)throw new e;
      btn.click();
    },
    skipNext:()=>{
      const api=Se()?.PlayerAPI;
      if(typeof api?.skipToNext==="function"){try{api.skipToNext();return}catch{}}
      const btn=document.querySelector('[data-testid="control-button-skip-forward"]');
      if(!btn)throw new e;
      btn.click();
    },
    setPosition:t=>{
      const sec=Math.max(0,Number(t)||0);
      const api=Se()?.PlayerAPI;
      if(typeof api?.seekTo==="function"){try{api.seekTo(Math.round(sec*1000));return}catch{}}
      const dur=fe.info.duration();
      const bar=document.querySelector('[data-testid="playback-progressbar"] [data-testid="progress-bar"], [data-testid="playback-progressbar"]');
      if(!bar||dur<=0)throw new e;
      _spClickBar(bar,sec/dur);
    },
    setVolume:t=>{
      const pct=Math.max(0,Math.min(100,Math.round(Number(t)||0)));
      const frac=pct/100;
      const sp=Se();
      if(typeof sp?.PlaybackAPI?.setVolume==="function"){try{sp.PlaybackAPI.setVolume(frac);return}catch{}}
      if(typeof sp?.PlayerAPI?.setVolume==="function"){try{sp.PlayerAPI.setVolume(frac);return}catch{}}
      const bar=document.querySelector('[data-testid="volume-bar"] [data-testid="progress-bar"], [data-testid="volume-bar"]');
      if(bar&&_spClickBar(bar,frac))return;
      const inp=document.querySelector('[data-testid="volume-bar"] input[type="range"]');
      if(inp){
        const max=Number(inp.max||1);
        const val=max<=1?frac:pct;
        const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")?.set;
        if(setter)setter.call(inp,String(val));else inp.value=String(val);
        inp.dispatchEvent(new Event("input",{bubbles:!0}));
        inp.dispatchEvent(new Event("change",{bubbles:!0}));
        return;
      }
      throw new e;
    },
    setRating:t=>{
      p(fe,t,{
        toggleLike:()=>{
          const sp=Se();
          const uri=sp?.PlayerAPI?._state?.item?.uri;
          const isLiked=5===fe.info.rating();
          if(uri&&sp?.LibraryAPI){
            try{
              if(isLiked&&typeof sp.LibraryAPI.remove==="function"){
                sp.LibraryAPI.remove({uris:[uri]});
                _spLikedUriSet.delete(uri);
                return;
              }
              if(!isLiked&&typeof sp.LibraryAPI.add==="function"){
                sp.LibraryAPI.add({uris:[uri]});
                _spLikedUriSet.add(uri);
                return;
              }
            }catch{}
          }
          const btn=_spLikeBtn();
          if(!btn)throw new e;
          btn.click();
          if(uri){isLiked?_spLikedUriSet.delete(uri):_spLikedUriSet.add(uri)}
        }
      });
    },
    setRepeat:t=>{
      const api=Se()?.PlayerAPI;
      if(typeof api?.setRepeat==="function"){
        try{api.setRepeat(t===r.ALL?1:t===r.ONE?2:0);return}catch{}
      }
      const btn=document.querySelector('[data-testid="control-button-repeat"]');
      if(!btn)throw new e;
      f(btn,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},fe.info.repeat(),t);
    },
    setShuffle:t=>{
      const want=Boolean(t);
      const api=Se()?.PlayerAPI;
      if(typeof api?.setShuffle==="function"){try{api.setShuffle(want);return}catch{}}
      if(fe.info.shuffle()===want)return;
      const btn=document.querySelector('[data-testid="control-button-shuffle"]');
      if(!btn)throw new e;
      btn.click();
    }
  },
  controls:()=>b(fe,{ratingSystem:n.LIKE,availableRepeat:r.NONE|r.ALL|r.ONE,canSetState:!0,canSkipPrevious:!0,canSkipNext:!0,canSetPosition:!0,canSetVolume:!0,canSetRating:!0,canSetRepeat:!0,canSetShuffle:!0})
},ye=fe;let ge=100;const ve={debug:{},init:null,ready:()=>!!document.querySelector("#footerPlayer"),info:m({name:()=>"Tidal",title:()=>document.querySelector("#footerPlayer span")?.innerText??"",artist:()=>document.querySelectorAll("#footerPlayer span")[1]?.innerText??"",album:()=>document.querySelectorAll("#footerPlayer a")[2]?.textContent??"",cover:()=>{const e=document.querySelector("#footerPlayer img")?.src.split("/").slice(0,-1).join("/");return e?e+"/1280x1280.jpg":""},state:()=>{const e=document.querySelectorAll("#playbackControlBar button")[2],t=e?.getAttribute("data-type");return"button__pause"===t?o.PAUSED:"button__play"===t?o.PLAYING:o.STOPPED},position:()=>l(document.querySelector("#footerPlayer time")?.innerText??"0"),duration:()=>l(document.querySelectorAll("#footerPlayer time")[1]?.innerText??"0"),volume:()=>{const e=document.querySelector("#nativeRange input");return e?(ge=parseInt(e.value),ge):ge},rating:()=>"true"===document.querySelector("#footerPlayer .favorite-button")?.getAttribute("aria-checked")?5:0,repeat:()=>{const e=document.querySelectorAll("#playbackControlBar button")[4],t=e?.getAttribute("data-type");return"button__repeatAll"===t?r.ALL:"button__repeatSingle"===t?r.ONE:r.NONE},shuffle:()=>"true"===document.querySelector("#playbackControlBar button")?.getAttribute("aria-checked")}),events:{setState:e=>{const t=document.querySelectorAll("#playbackControlBar button")[2];if(!t)throw new Event("Failed to find button");y(t,ve.info.state(),e)},skipPrevious:()=>{const t=document.querySelectorAll("#playbackControlBar button")[1];if(!t)throw new e;t.click()},skipNext:()=>{const t=document.querySelectorAll("#playbackControlBar button")[3];if(!t)throw new e;t.click()},setPosition:t=>{const o=h(ve,t),n=document.querySelector('div[data-test="interaction-layer"]');if(!n)throw new e;const r=n.getBoundingClientRect(),a=o*r.width;n.dispatchEvent(new MouseEvent("mousedown",{view:window,bubbles:!0,cancelable:!0,clientX:r.left+a,clientY:r.top+r.height/2})),n.dispatchEvent(new MouseEvent("mouseup",{view:window,bubbles:!0,cancelable:!0,clientX:r.left+a,clientY:r.top+r.height/2}))},setVolume:null,setRating:t=>{p(ve,t,{toggleLike:()=>{const t=document.querySelector("#footerPlayer .favorite-button");if(!t)throw new e;t.click()}})},setRepeat:t=>{const o=ve.info.repeat();if(o===t)return;const n=document.querySelectorAll("#playbackControlBar button")[4];if(!n)throw new e;f(n,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},o,t)},setShuffle:t=>{if(ve.info.shuffle()===t)return;const o=document.querySelector("#playbackControlBar button");if(!o)throw new e;o.click()}},controls:()=>b(ve,{ratingSystem:n.LIKE,availableRepeat:r.NONE|r.ALL|r.ONE,canSkipPrevious:g(document.querySelectorAll("#playbackControlBar button")[1]),canSkipNext:g(document.querySelectorAll("#playbackControlBar button")[3])})},be=ve,he={debug:{vid:()=>document.querySelector('[data-a-target="video-player"] video, .video-player video')||document.querySelector("video"),live:v=>!!v&&(!isFinite(v.duration)||v.duration>=1e9),up:()=>{const t=document.querySelector("span.live-time"),s=(t?.firstChild?.textContent||t?.innerText||"").split("\n")[0].trim();return/^\d+(:\d+)+$/.test(s)?l(s):0},esc:s=>s.replace(/["\\]/g,"\\$&")},init:null,ready:()=>!!he.debug.vid(),info:m({name:()=>"Twitch",title:()=>document.querySelector('[data-a-target="stream-title"]')?.innerText||navigator.mediaSession?.metadata?.title||"",artist:()=>document.querySelector("h1.tw-title")?.innerText||navigator.mediaSession?.metadata?.artist||"",album:()=>document.querySelector('a[data-a-target="stream-game-link"] > span, [data-a-target="video-info-game-boxart-link"] p')?.innerText??"",cover:()=>{const a=he.info.artist(),im=a?document.querySelector(`img[alt="${he.debug.esc(a)}" i]`):null;return(im?.src||i()||"").replace(/-\d+x\d+\.(png|jpe?g|webp)/i,"-600x600.$1")},state:()=>{const v=he.debug.vid();return v?v.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>{const v=he.debug.vid();return v?he.debug.live(v)?he.debug.up():v.currentTime:0},duration:()=>{const v=he.debug.vid();return v?he.debug.live(v)?he.debug.up():v.duration:0},volume:()=>{const q=_wnpTwP();if(q)try{return q.isMuted()?0:100*q.getVolume()}catch{}const v=he.debug.vid();return!v||v.muted?0:100*v.volume},rating:()=>0,repeat:()=>r.NONE,shuffle:()=>!1}),events:{setState:s=>{const v=he.debug.vid();if(!v)throw new e;s===o.PLAYING?v.play():v.pause()},skipPrevious:null,skipNext:null,setPosition:p=>{const v=he.debug.vid();if(!v||he.debug.live(v))throw new e;v.currentTime=p},setVolume:x=>{const v=he.debug.vid();if(!v)throw new e;const q=_wnpTwP();_wnpLiveVol(v,x,q?_wnpTwApi(q):null)},setRating:null,setRepeat:null,setShuffle:null},controls:()=>{const v=he.debug.vid();return b(he,{canSetPosition:!!v&&!he.debug.live(v)})}},we=he,Pe=()=>window?.getAudioPlayer?.();function ke(e){return(new DOMParser).parseFromString(e,"text/html").querySelector("html").textContent}const Ne={debug:{getPlayer:Pe,unescape:ke},init:null,ready:()=>!!Pe(),info:m({name:()=>"VK",title:()=>ke(Pe()?.stats?.currentAudio?.title??""),artist:()=>ke(Pe()?.stats?.currentAudio?.performer??""),album:()=>"",cover:()=>Pe()?.stats?.currentAudio?.coverUrl_p??"",state:()=>Pe()?.getCurrentPlaylist()?Pe().isPlaying()?o.PLAYING:o.PAUSED:o.STOPPED,position:()=>(Pe()?.getCurrentProgress()??0)*Ne.info.duration(),duration:()=>Pe()?.stats?.currentAudio?.duration??0,volume:()=>(Pe()?.getVolume()??1)**(1/3)*100,rating:()=>0,repeat:()=>Pe()?.isRepeatAll()?r.ALL:Pe()?.isRepeatCurrentAudio()?r.ONE:r.NONE,shuffle:()=>Pe()?.getPlaylistQueue()?.shuffled??!1}),events:{setState:e=>{switch(e){case o.STOPPED:d(Pe()?.stop)();break;case o.PAUSED:d(Pe()?.pause)();break;case o.PLAYING:d(Pe()?.play)()}},skipPrevious:()=>d(Pe()?.playPrev)(),skipNext:()=>d(Pe()?.playNext)(),setPosition:e=>d(Pe()?.seekToTime)(e),setVolume:e=>d(Pe()?.setVolume)((e/100)**3),setRating:null,setRepeat:e=>{const t=d(Pe());switch(e){case r.NONE:t.isRepeatCurrentAudio()&&t.toggleRepeatCurrentAudio(),t.isRepeatAll()&&t.toggleRepeatAll();break;case r.ALL:t.isRepeatCurrentAudio()&&t.toggleRepeatCurrentAudio(),t.isRepeatAll()||t.toggleRepeatAll();break;case r.ONE:t.isRepeatAll()&&t.toggleRepeatAll(),t.isRepeatCurrentAudio()||t.toggleRepeatCurrentAudio()}},setShuffle:e=>d(Pe()?.getPlaylistQueue()?.shuffle)(e)},controls:()=>b(Ne,{availableRepeat:r.NONE|r.ALL|r.ONE})},Ee=Ne,Ae={debug:{},init:null,ready:()=>!!(navigator.mediaSession.metadata&&(document.querySelector(".player-controls__btn_play")||document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Воспроизведение"]')||document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Playback"]')||document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Пауза"]'))||document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Pause"]')),info:m({name:()=>"Yandex Music",title:()=>navigator.mediaSession.metadata?.title??"",artist:()=>navigator.mediaSession.metadata?.artist??"",album:()=>navigator.mediaSession.metadata?.album??"",cover:()=>i(),state:()=>{const e=document.querySelector(".player-controls__btn_play")??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Воспроизведение"]')??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Playback"]')??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Пауза"]')??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Pause"]');return e?e.classList.contains("d-icon_play")||"Воспроизведение"===e.getAttribute("aria-label")||"Playback"===e.getAttribute("aria-label")?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>l((document.querySelector(".progress__bar .progress__left")??document.querySelector('span[class*="Timecode_root_start"]'))?.innerText??"0"),duration:()=>l((document.querySelector(".progress__bar .progress__right")??document.querySelector('span[class*="Timecode_root_end"]'))?.innerText??"0"),volume:()=>{const e=document.querySelector(".volume__icon");if(e)return e.classList.contains(".volume__icon_mute")?0:100;const t=document.querySelector('input[aria-label="Управление громкостью"]');if(t)return 100*t.valueAsNumber;const o=document.querySelector('input[aria-label="Manage volume"]');return o?100*o.valueAsNumber:100},rating:()=>{if(document.querySelector(".player-controls__track-controls .d-icon_heart-full"))return 5;const e=document.querySelector("div[class*='PlayerBarDesktopWithBackgroundProgressBar_sonata'] button[aria-label=\"Нравится\"]")??document.querySelector("div[class*='PlayerBarDesktopWithBackgroundProgressBar_sonata'] button[aria-label=\"Like\"]");return e&&"true"===e.getAttribute("aria-pressed")?5:0},repeat:()=>{const e=document.querySelector(".player-controls__btn_repeat");if(e){if(e.classList.contains("player-controls__btn_repeat_state1"))return r.ALL;if(e.classList.contains("player-controls__btn_repeat_state2"))return r.ONE}const t=document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label*="Повтор"]')??document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label*="Repeat"]');if(t){if(t.getAttribute("aria-label")?.startsWith("Повтор списка")||t.getAttribute("aria-label")?.startsWith("Repeat playlist"))return r.ALL;if("Повтор трека"===t.getAttribute("aria-label")||"Repeat track"===t.getAttribute("aria-label"))return r.ONE}return r.NONE},shuffle:()=>{const e=document.querySelector(".player-controls__btn_shuffle");if(e)return e.classList.contains("player-controls__btn_on")??!1;const t=document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label*="поряд"]')??document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label="Shuffle"]');return!!t&&"true"===t.getAttribute("aria-pressed")}}),events:{setState:e=>{let t=document.querySelector(".player-controls__btn_play");if(t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Воспроизведение"]')),t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Playback"]')),t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Пауза"]')),t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label="Pause"]')),!t)throw new Event("Failed to find button");y(t,Ae.info.state(),e)},skipPrevious:()=>{let t=document.querySelector(".d-icon_track-prev");if(t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Предыдущ"]')),t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Prev"]')),!t)throw new e;t.click()},skipNext:()=>{let t=document.querySelector(".d-icon_track-next");if(t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Следующ"]')),t||(t=document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Next"]')),!t)throw new e;t.click()},setPosition:t=>{const o=h(Ae,t),n=document.querySelector(".progress__progress");if(!n)throw new e;const r=n.getBoundingClientRect(),a=o*r.width;n.dispatchEvent(new MouseEvent("mousedown",{bubbles:!0,cancelable:!0,view:window,clientX:r.left+a,clientY:r.top+r.height/2})),n.dispatchEvent(new MouseEvent("mouseup",{bubbles:!0,cancelable:!0,view:window,clientX:r.left+a,clientY:r.top+r.height/2}))},setVolume:t=>{const o=Ae.info.volume();if(0===o&&t>0||100===o&&t<100){const t=document.querySelector(".volume__btn")??document.querySelector('div[class*="ChangeVolume_root"] button');if(!t)throw new e;t.click()}},setRating:t=>{S(Ae,t,{toggleLike:()=>{let t=document.querySelector(".player-controls__btn .d-icon_heart")??document.querySelector("div[class*='PlayerBarDesktopWithBackgroundProgressBar_sonata'] button[aria-label=\"Нравится\"]");if(t||(t=document.querySelector("div[class*='PlayerBarDesktopWithBackgroundProgressBar_sonata'] button[aria-label=\"Like\"]")),!t)throw new e;t.click()},toggleDislike:()=>{let t=document.querySelector(".player-controls__btn .d-icon_heart-full")??document.querySelector("div[class*='PlayerBarDesktopWithBackgroundProgressBar_sonata'] button[aria-label=\"Нравится\"]");if(t||(t=document.querySelector("div[class*='PlayerBarDesktopWithBackgroundProgressBar_sonata'] button[aria-label=\"Like\"]")),!t)throw new e;t.click()}})},setRepeat:t=>{const o=Ae.info.repeat();if(o===t)return;const n=document.querySelector(".player-controls__btn_repeat")??document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label*="Повтор"]')??document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label*="Repeat"]');if(!n)throw new e;f(n,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},o,t)},setShuffle:t=>{if(Ae.info.shuffle()===t)return;let o=document.querySelector(".player-controls__btn_shuffle");if(o||(o=document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label*="поряд"]')),o||(o=document.querySelector('div[class*="SonataControlsDesktop_buttonContainer"] button[aria-label="Shuffle"]')),!o)throw new e;o.click()}},controls:()=>b(Ae,{ratingSystem:n.LIKE_DISLIKE,availableRepeat:r.NONE|r.ALL|r.ONE,canSkipPrevious:g(document.querySelector(".d-icon_track-prev")??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Предыдущ"]')??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Prev"]')),canSkipNext:g(document.querySelector(".d-icon_track-next")??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Следующ"]')??document.querySelector('div[class*="SonataControlsDesktop_sonataButtons"] button[aria-label*="Next"]'))})},qe=Ae,_ytUrlVid=()=>{const q=new URLSearchParams(location.search).get("v");if(q)return q;const m=location.pathname.match(/^\/(?:live|shorts)\/([^/?#]+)/);return m?m[1]:""},_ytPl=()=>{const c=_e();const cp=c?.player||c?.querySelector?.("#movie_player, #c4-player, .html5-video-player");if(cp&&"function"===typeof cp.getPlayerState)return cp;const pls=document.querySelectorAll("#movie_player, #c4-player, .html5-video-player");for(const p of pls){try{const st=p.getPlayerState?.();if((1===st||3===st)&&p.offsetParent!==null)return p}catch{}}for(const p of pls){if(p.offsetParent!==null&&"function"===typeof p.getPlayerState)return p}return document.querySelector("#movie_player")||document.querySelector("#c4-player")||document.querySelector(".html5-video-player")},_ytVid=()=>{const p=_ytPl();const pv=p?.querySelector?.("video.html5-main-video[src], video[src], video");if(pv)return pv;return _e()?.querySelector("video.html5-main-video[src], video[src], video")||document.querySelector("#movie_player video, #c4-player video, video.html5-main-video")},_e=()=>Le.getContainer(),Le={getContainer:()=>{const t=document.querySelector("ytd-shorts");if(t?.active||location.pathname.startsWith("/shorts"))return t||document.body;const o=document.querySelector("ytd-miniplayer");if(o?.active)return o;const n=document.querySelector("ytd-watch-flexy, ytd-watch-grid");if(n?.active||(n&&(location.pathname.startsWith("/watch")||location.pathname.startsWith("/live"))))return n;const ch=document.querySelector("ytd-channel-video-player-renderer");if(ch&&ch.offsetParent!==null&&ch.querySelector("video"))return ch;const e=document.querySelector("ytd-video-preview");if(e?.active&&!location.pathname.startsWith("/watch")&&!location.pathname.startsWith("/live"))return e;return document.querySelector("#movie_player, #c4-player")?document.body:null},getRatingButtons:()=>{const o=_e()||document;let e=null,t=null;if("YTD-SHORTS"===o.nodeName){const a=o.querySelector("ytd-reel-video-renderer[is-active]")||o;e=a.querySelector("#like-button button, like-button-view-model button");t=a.querySelector("#dislike-button button, dislike-button-view-model button")}else{const scope=document.querySelector("ytd-watch-metadata")||o;e=scope.querySelector("like-button-view-model button, #segmented-like-button button, segmented-like-dislike-button-view-model like-button-view-model button");t=scope.querySelector("dislike-button-view-model button, #segmented-dislike-button button, segmented-like-dislike-button-view-model dislike-button-view-model button")}return{likeButton:e,dislikeButton:t}},getVideoDetails:()=>{let e;const t=Le.getContainer();if(t){switch(t.localName){case"ytd-video-preview":e=t?.videoPreviewFetchRequest?.result_?.videoDetails;break;case"ytd-miniplayer":e=t?.watchResponse?.playerResponse?.videoDetails;break;case"ytd-shorts":case"ytd-watch-flexy":case"ytd-watch-grid":e=t?.playerData?.videoDetails;break;default:e=document.querySelector("ytd-app")?.data?.playerResponse?.videoDetails}}const vd=_ytPl()?.getVideoData?.();const urlVid=_ytUrlVid();const wantVid=vd?.video_id||urlVid||"";if(wantVid&&e?.videoId&&e.videoId!==wantVid)e=null;if(!e||!e.title){if(vd&&vd.title)e={title:vd.title,author:vd.author||"",videoId:vd.video_id||urlVid||""}}return e??{}},getPlaylistDetails:()=>Le.getContainer()?.querySelector("#playlist")?.data??{},findChapterListInComments:()=>{const e=new URL(window.location.href);return Array.from(document.querySelectorAll("ytd-comment-thread-renderer > ytd-comment-renderer#comment")).map((t=>Array.from(t.querySelector("#content-text")?.children||[]).map((t=>function(t){if(!t.href)return null;const o=new URL(t.href);if(o.pathname===e.pathname&&o.searchParams.get("v")===e.searchParams.get("v")){const e=o.searchParams.get("t");if(null!==e){const t=parseInt(e);if(!isNaN(t))return t}}return null}(t))).filter((e=>null!==e)))).filter((e=>e.length>2)).sort(((e,t)=>e.length-t.length))[0]||null},findMarkerList:e=>{if(!e)return null;const t=Array.from(e.querySelectorAll("ytd-macro-markers-list-item-renderer > a")).map((e=>{if(!e.href)return null;const t=new URL(e.href).searchParams.get("t");if(null!==t){const e=parseInt(t);if(!isNaN(e))return e}return null})).filter((e=>null!==e));return t.length>2?t:null},findChapterList:()=>{const e=_e();if("ytd-watch-flexy"!==e?.localName&&"content"!==e?.id)return null;const t=document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-macro-markers-description-chapters"]'),o=Le.findMarkerList(t);if(o)return o;const n=Le.findChapterListInComments();if(n)return n;const r=document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-macro-markers-auto-chapters"]');return Le.findMarkerList(r)||null},findNearestChapters:()=>{if(!v.YouTubeSkipChapters)return null;const e=Le.findChapterList()?.sort(((e,t)=>e-t));if(!e)return null;const t=_ytVid()?.currentTime||0;let o=null,n=null;for(let r=0;r<e.length;r++){if(e[r]>t){o=e[r];break}n=t-e[r]<=3?n:e[r]}return{next:o,previous:n}},findBiggestImage:e=>0===e.length?null:e.reduce(((e,t)=>{const o=(e.width||0)*(e.height||0);return(t.width||0)*(t.height||0)-o>0?t:e}),e[0]).url},De={debug:{getContainer:_e,Utils:Le},init:null,ready:()=>!!(_ytVid()||_ytPl()),info:m({name:()=>"YouTube",title:()=>{const e=Le.getVideoDetails();if(e?.title)return e.title;const ms=navigator.mediaSession?.metadata?.title;if(ms)return ms;return document.querySelector("ytd-watch-metadata h1 yt-formatted-string, h1.ytd-watch-metadata")?.textContent?.trim()||""},artist:()=>{const e=Le.getVideoDetails();if(e?.author)return e.author;const ms=navigator.mediaSession?.metadata?.artist;if(ms)return ms;return document.querySelector("ytd-watch-metadata ytd-channel-name a, #owner #channel-name a")?.textContent?.trim()||""},album:()=>{const e=Le.getPlaylistDetails();return e?.title?e.title:""},cover:()=>{const e=Le.getVideoDetails();const vid=e?.videoId||_ytPl()?.getVideoData?.()?.video_id||_ytUrlVid()||"";if(e?.thumbnail?.thumbnails?.length&&(!vid||!e.videoId||e.videoId===vid)){const t=Le.findBiggestImage(e.thumbnail.thumbnails);if(t){if(t.includes("i.ytimg.com/vi_webp/")){const m=t.match(/i\.ytimg\.com\/vi_webp\/([^/?#]+)\//);if(m)return`https://i.ytimg.com/vi/${m[1]}/maxresdefault.jpg`}return t.includes("i.ytimg.com/vi/")?t.split("?")[0]:t}}const ms=i();if(ms&&(!vid||ms.includes(vid)))return ms;return vid?`https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`:""},state:()=>{if("ytd-video-preview"===Le.getContainer()?.localName){const pv=_ytVid(),pp=_ytPl();if(pv?.muted||pp?.isMuted?.()||0===De.info.volume())return o.STOPPED}const p=_ytPl();const st=p?.getPlayerState?.();if(1===st||3===st)return o.PLAYING;if(2===st)return o.PAUSED;const v=_ytVid();return v&&v.readyState>=1?(v.ended?o.STOPPED:v.paused?o.PAUSED:o.PLAYING):o.STOPPED},position:()=>{const p=_ytPl();const t=p?.getCurrentTime?.();if(typeof t==="number"&&isFinite(t))return t;const v=_ytVid();return v&&isFinite(v.currentTime)?v.currentTime:0},duration:()=>{const p=_ytPl();const d=p?.getDuration?.();if(typeof d==="number"&&d>0&&isFinite(d))return d;const v=_ytVid();return v&&v.duration>0&&isFinite(v.duration)?v.duration:0},volume:()=>{const p=_ytPl();if(p&&typeof p.getVolume==="function")return p.isMuted?.()?0:p.getVolume();const v=_ytVid();return v?(v.muted?0:Math.round(v.volume*100)):100},rating:()=>{const e=Le.getRatingButtons();return e.likeButton&&"true"==e.likeButton.getAttribute("aria-pressed")?5:e.dislikeButton&&"true"==e.dislikeButton.getAttribute("aria-pressed")?1:0},repeat:()=>{if(_ytVid()?.loop)return r.ONE;const e=_e()?.querySelector("#playlist-action-menu path")?.getAttribute("d");return"M20 14h2v5l-16.16.02 1.77 1.77L6.2 22.2 1.99 18l4.21-4.21 1.41 1.41-1.82 1.82L20 17v-3zM4 7l14.21-.02-1.82 1.82 1.41 1.41L22.01 6 17.8 1.79 16.39 3.2l1.77 1.77L2 5v6h2V7z"===e?r.ALL:r.NONE},shuffle:()=>{const b=document.querySelector('#playlist-action-menu button[aria-label*="losow" i], #playlist-action-menu button[aria-label*="shuffle" i], ytd-playlist-panel-renderer button[aria-label*="losow" i], ytd-playlist-panel-renderer button[aria-label*="shuffle" i]')||_e()?.querySelectorAll("#playlist-action-menu button")[1];return"true"===b?.getAttribute("aria-pressed")}}),events:{setState:e=>{const p=_ytPl(),v=_ytVid();switch(e){case o.STOPPED:if(p?.stopVideo)p.stopVideo();else if(v)v.pause();break;case o.PAUSED:if(p?.pauseVideo)p.pauseVideo();else if(v)v.pause();break;case o.PLAYING:if(p?.playVideo)p.playVideo();else if(v)v.play();break}},skipPrevious:()=>{const c=Le.findNearestChapters();if(c?.previous)return De.events.setPosition?.(c.previous);const pb=document.querySelector(".ytp-prev-button");if(pb&&pb.getAttribute("aria-disabled")!=="true"&&pb.offsetParent!==null){pb.click();return}const p=_ytPl();if(p?.previousVideo){p.previousVideo();return}const v=_ytVid();if(v&&v.currentTime>3){v.currentTime=0;return}history.back()},skipNext:()=>{const c=Le.findNearestChapters();if(c?.next)return De.events.setPosition?.(c.next);const nb=document.querySelector(".ytp-next-button");if(nb&&nb.getAttribute("aria-disabled")!=="true"){nb.click();return}const p=_ytPl();if(p?.nextVideo)p.nextVideo()},setPosition:e=>{const p=_ytPl();if(typeof p?.seekTo==="function"){p.seekTo(e,!0);return}const v=_ytVid();if(v)v.currentTime=e},setVolume:e=>{const vol=Math.max(0,Math.min(100,Math.round(Number(e)||0)));const p=_ytPl();if(p){if(vol>0&&p.isMuted?.())p.unMute?.();if(typeof p.setVolume==="function")p.setVolume(vol);if(0===vol&&p.mute)p.mute()}const v=_ytVid();if(v){v.muted=0===vol;v.volume=vol/100}},setRating:t=>{S(De,t,{toggleLike:()=>{const t=Le.getRatingButtons();if(!t.likeButton)throw new e;t.likeButton.click()},toggleDislike:()=>{const t=Le.getRatingButtons();if(!t.dislikeButton)throw new e;t.dislikeButton.click()}})},setRepeat:t=>{const o=document.querySelector("#playlist-action-menu button");if(o){const e=De.info.repeat();if(e===t)return;f(o,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},e,t)}else{const v=_ytVid();if(!v)throw new e;v.loop=t===r.ONE}},setShuffle:t=>{const o=document.querySelector('#playlist-action-menu button[aria-label*="losow" i], #playlist-action-menu button[aria-label*="shuffle" i], ytd-playlist-panel-renderer button[aria-label*="losow" i], ytd-playlist-panel-renderer button[aria-label*="shuffle" i]')||document.querySelectorAll("#playlist-action-menu button")[1];if(o){if(De.info.shuffle()===t)return;o.click();return}const links=(_ytUpNextLinks||[]).filter(Boolean);if(links.length>0){links[Math.floor(Math.random()*links.length)].click();return}const recs=document.querySelectorAll("#related a[href*='/watch'], ytd-watch-next-secondary-results-renderer a[href*='/watch']");if(recs.length>0){recs[Math.floor(Math.random()*Math.min(recs.length,20))].click();return}throw new e}},controls:()=>b(De,{ratingSystem:n.LIKE_DISLIKE,availableRepeat:document.querySelector("#playlist-action-menu button")?r.NONE|r.ALL|r.ONE:r.NONE|r.ONE,canSetState:!!(_ytPl()||_ytVid()),canSetPosition:!!(_ytPl()||_ytVid()),canSetVolume:!!(_ytPl()||_ytVid()),canSetRating:!!(Le.getRatingButtons().likeButton||Le.getRatingButtons().dislikeButton),canSkipPrevious:!0,canSkipNext:!0,canSetShuffle:!1})},Ie=De,Oe=()=>document.querySelector("#movie_player");let Te=!1;const Re={debug:{getPlayer:Oe},init:null,ready:()=>!!document.querySelector(".ytp-title-text")?.innerText.length&&!document.querySelector(".html5-video-player")?.classList.contains("unstarted-mode"),info:m({name:()=>"YouTube Embeds",title:()=>navigator.mediaSession.metadata?.title??"",artist:()=>navigator.mediaSession.metadata?.artist??"",album:()=>navigator.mediaSession.metadata?.album??"",cover:()=>i(),state:()=>{const e=Oe()?.getPlayerState();switch(e){case 1:return o.PLAYING;case 2:return o.PAUSED;default:return o.STOPPED}},position:()=>Oe()?.getCurrentTime()??0,duration:()=>Oe()?.getDuration()??0,volume:()=>Oe()?.getVolume()??100,rating:()=>0,repeat:()=>{const e=document.querySelector("video");return e&&e.loop?r.ONE:r.NONE},shuffle:()=>Te}),events:{setState:e=>{switch(e){case o.STOPPED:d(Oe()?.stopVideo)();break;case o.PAUSED:d(Oe()?.pauseVideo)();break;case o.PLAYING:d(Oe()?.playVideo)()}},skipPrevious:()=>d(Oe()?.previousVideo)(),skipNext:()=>d(Oe()?.nextVideo)(),setPosition:e=>d(Oe()?.seekTo)(e),setVolume:e=>d(Oe()?.setVolume)(e),setRating:null,setRepeat:t=>{const o=document.querySelector("video");if(!o)throw new e;o.loop=t===r.ONE},setShuffle:e=>{Te=e,d(Oe()?.setShuffle)(e)}},controls:()=>b(Re,{availableRepeat:r.NONE|r.ONE,canSetShuffle:!1})},xe=Re,ytmBar=()=>document.querySelector("ytmusic-player-bar"),ytmVid=()=>document.querySelector("#movie_player video")??document.querySelector("video"),Be=()=>ytmBar()?.playerApi||document.querySelector("#movie_player"),Ce=(t,...o)=>{const n=Be();if(!n||"function"!=typeof n[t])throw new e;return n[t](...o)},ytmBtn=e=>{const t=ytmBar()??document;for(const o of e){const e=t.querySelector(o);if(!e)continue;const n=e.matches?.("button")?e:e.querySelector?.("button")??e;if(!n||n.disabled||"true"===n.getAttribute?.("aria-disabled")||e.disabled||"true"===e.getAttribute?.("aria-disabled"))continue;return n}return null},Ve=()=>{const e=ytmBar()??document,t=e.querySelector("segmented-like-dislike-button-view-model")??document.querySelector("segmented-like-dislike-button-view-model");if(t)return{like:t.querySelector("like-button-view-model button"),dislike:t.querySelector("dislike-button-view-model button")};const o=e.querySelector("#like-button-renderer")??document.querySelector("#like-button-renderer");if(o){const e=o.querySelector("#button-shape-like button")??o.querySelector(".like button"),t=o.querySelector("#button-shape-dislike button")??o.querySelector(".dislike button");if(e||t)return{like:e,dislike:t}}const n=e.querySelectorAll(".middle-controls-buttons button");return{like:n[1]??null,dislike:n[0]??null}},Ye={debug:{getPlayer:Be},init:null,ready:()=>{const e=Be();if(e&&"function"==typeof e.getPlayerState){try{if("function"!=typeof e.isReady||e.isReady())return!0}catch{}}const t=ytmBar(),o=ytmVid();return!!t&&!!o&&(o.readyState>=1||!!navigator.mediaSession.metadata?.title)},info:m({name:()=>"YouTube Music",title:()=>navigator.mediaSession.metadata?.title||ytmBar()?.querySelector(".title")?.textContent?.trim()||"",artist:()=>{if(navigator.mediaSession.metadata?.artist)return navigator.mediaSession.metadata.artist;const e=ytmBar()?.querySelector(".byline");return e?(e.querySelector("a")?.textContent||e.textContent||"").split("•")[0].trim():""},album:()=>navigator.mediaSession.metadata?.album??"",cover:()=>{const e=i();if(e)return e;const t=ytmBar()?.querySelector("img.image, .thumbnail-image-wrapper img");return t?.src&&t.src.startsWith("http")?t.src.replace(/=w\d+-h\d+-/,"=w226-h226-"):""},state:()=>{const e=Be()?.getPlayerState?.();if(1===e)return o.PLAYING;if(2===e)return o.PAUSED;const t=ytmVid();return t&&t.readyState>=1?t.ended?o.STOPPED:t.paused?o.PAUSED:o.PLAYING:o.STOPPED},position:()=>Be()?.getCurrentTime?.()??ytmVid()?.currentTime??0,duration:()=>{const e=document.querySelector(".time-info")?.innerText;return e&&e.includes(" / ")?l(e.trim().split(" / ")[1]):Be()?.getDuration?.()??ytmVid()?.duration??0},volume:()=>{const e=Be();if(e&&"function"==typeof e.getVolume)return e.isMuted?.()?0:e.getVolume();const t=ytmVid();return t?t.muted?0:100*t.volume:100},rating:()=>{const e=ytmBar()?.querySelector("#like-button-renderer")??document.querySelector("#like-button-renderer"),t=document.querySelector("segmented-like-dislike-button-view-model")?null:e?.getAttribute("like-status");if("LIKE"===t)return 5;if("DISLIKE"===t)return 1;if(t)return 0;const{like:o,dislike:n}=Ve();return"true"===o?.getAttribute("aria-pressed")?5:"true"===n?.getAttribute("aria-pressed")?1:0},repeat:()=>{const e=ytmBar()?.getAttribute("repeat-mode");switch(e){case"ONE":return r.ONE;case"ALL":return r.ALL;default:return r.NONE}},shuffle:()=>!!ytmBar()?.hasAttribute?.("shuffle-on")}),events:{setState:t=>{switch(t){case o.STOPPED:try{Ce("stopVideo")}catch{const t=ytmVid();if(!t)throw new e;t.pause(),t.currentTime=0}break;case o.PAUSED:try{Ce("pauseVideo")}catch{const t=ytmVid();if(t)t.pause();else{const t=ytmBtn(["#play-pause-button",".play-pause-button"]);if(!t)throw new e;t.click()}}break;case o.PLAYING:try{Ce("playVideo")}catch{const t=ytmVid();if(t)t.play();else{const t=ytmBtn(["#play-pause-button",".play-pause-button"]);if(!t)throw new e;t.click()}}}},skipPrevious:()=>{const t=ytmVid();if(t&&t.currentTime>1){try{Be()?.seekTo?.(0,!0)}catch{}t.currentTime=0}const o=ytmBtn([".previous-button","tp-yt-paper-icon-button.previous-button",".left-controls-buttons yt-icon-button.previous-button"]);if(o)return void o.click();Ce("previousVideo")},skipNext:()=>{const t=ytmBtn([".next-button","tp-yt-paper-icon-button.next-button",".left-controls-buttons yt-icon-button.next-button"]);if(t)return void t.click();Ce("nextVideo")},setPosition:t=>{const o=Be();if(o&&"function"==typeof o.seekTo)return void o.seekTo(t,!0);const n=ytmVid();if(!n||!Number.isFinite(t))throw new e;n.currentTime=Math.max(0,Math.min(t,n.duration||t))},setVolume:t=>{const o=Be();if(o&&"function"==typeof o.setVolume)return t>0&&o.isMuted?.()&&o.unMute?.(),void o.setVolume(t);const n=ytmVid();if(!n||!Number.isFinite(t))throw new e;t>0&&(n.muted=!1),n.volume=Math.max(0,Math.min(1,t/100))},setRating:t=>{S(Ye,t,{toggleLike:()=>{const t=Ve().like;if(!t)throw new e;t.click()},toggleDislike:()=>{const t=Ve().dislike;if(!t)throw new e;t.click()}})},setRepeat:t=>{const o=Ye.info.repeat();if(o===t)return;const n=document.querySelector(".repeat");if(!n)throw new e;f(n,{[r.NONE]:0,[r.ALL]:1,[r.ONE]:2},o,t)},setShuffle:()=>{const b=ytmBar();if("function"==typeof b?.queue?.shuffle){b.queue.shuffle();return}const t=document.querySelector("ytmusic-player-bar .shuffle, .shuffle");if(!t)throw new e;t.click()}},controls:()=>b(Ye,{ratingSystem:n.LIKE_DISLIKE,availableRepeat:r.NONE|r.ALL|r.ONE})},Me=Ye;let Ue=0,Ge=o.STOPPED,Ke=!1;const ze=[N,q,D,C,U,z,F,Q,ee,oe,ae,ce,me,ye,be,we,Ee,qe,Ie,xe,Me];function We(e){return{...a,name:e.info.name(),title:e.info.title(),artist:e.info.artist(),album:e.info.album(),cover:e.info.cover(),state:e.info.state(),position:e.info.position(),duration:e.info.duration(),volume:e.info.volume(),rating:e.info.rating(),repeat:e.info.repeat(),shuffle:e.info.shuffle(),ratingSystem:e.controls().ratingSystem,availableRepeat:e.controls().availableRepeat,canSetState:e.controls().canSetState,canSkipPrevious:e.controls().canSkipPrevious,canSkipNext:e.controls().canSkipNext,canSetPosition:e.controls().canSetPosition,canSetVolume:e.controls().canSetVolume,canSetRating:e.controls().canSetRating,canSetRepeat:e.controls().canSetRepeat,canSetShuffle:e.controls().canSetShuffle}}function Xe(e,t){window.postMessage({type:"wnp-response",messageId:e,returnValue:t},window.location.origin)}function _wnpFromUs(e){return e.source===window&&e.origin===window.location.origin}window._wnp={},ze.forEach((e=>{window._wnp[e.info.name().replace(" ","")]=e})),(async()=>{v=await c()})(),window.addEventListener("message",(n=>{if(!_wnpFromUs(n)||"wnp-message"!==n.data?.type)return;const{messageId:r,siteName:i,func:s,args:l}=n.data,u=ze.find((e=>e.info.name()==i));if(!u)return Xe(r,t.FAILED);try{switch(s){case"init":u.init&&u.init();break;case"getPlayerOptimized":{if(!u.ready())return Xe(r,a);const e=u.info.state();if(e!=Ge||e==o.PLAYING||Ke)return Ge=e,Ke=!1,Xe(r,We(u));if(Ue++,Ue<4)return Xe(r,null);Ue=0,Xe(r,We(u));break}case"getPlayer":Xe(r,We(u));break;default:if(!Object.hasOwn(u.events,s))return Xe(r,t.FAILED);u.events[s](l),Xe(r,t.SUCCEEDED)}}catch(o){o instanceof e||console.error("[YTMusicTaskbar] Failed to handle event error (2)",o),Xe(r,t.FAILED)}}));function _ytmQText(e){return e?e.runs?e.runs.map((e=>e.text||"")).join(""):e.simpleText||"":""}function _ytmQThumb(e){const t=e?.thumbnail?.thumbnails;if(Array.isArray(t)&&t.length){const o=t.find((e=>(e.width||0)>=80))||t[t.length-1];let n=o?.url||"";if(n.startsWith("//")&&(n="https:"+n),n.startsWith("http"))return n}return""}let _ytUpNextLinks=[],_scQueueBtns=[],_scClientId="",_scAuth="";if("soundcloud.com"===location.hostname){  try{    const _scNoteUrl=u=>{try{const m=String(u||"").match(/[?&]client_id=([a-zA-Z0-9_-]{16,64})/);if(m)_scClientId=m[1]}catch{}};    const _scNoteAuth=v=>{const s=String(v||"").trim();if(/^(OAuth|Bearer)\s+(?!undefined$|null$)\S+/i.test(s))_scAuth=s};    const _origFetch=window.fetch;    if("function"===typeof _origFetch){      window.fetch=function(input,init){        try{          const url="string"===typeof input?input:(input?.url||"");          if(url.includes("soundcloud.com"))_scNoteUrl(url);          const h=init?.headers;          if(h){            if(h instanceof Headers){const a=h.get("authorization");if(a)_scNoteAuth(a)}            else if(Array.isArray(h)){for(const[k,v]of h)if(String(k).toLowerCase()==="authorization")_scNoteAuth(v)}            else if("object"===typeof h){for(const k of Object.keys(h))if(k.toLowerCase()==="authorization")_scNoteAuth(h[k])}          }        }catch{}        return _origFetch.apply(this,arguments);      };    }    const _xo=XMLHttpRequest.prototype.open,_xh=XMLHttpRequest.prototype.setRequestHeader;    XMLHttpRequest.prototype.open=function(m,u){try{if(String(u||"").includes("soundcloud.com"))_scNoteUrl(u)}catch{}return _xo.apply(this,arguments)};    XMLHttpRequest.prototype.setRequestHeader=function(k,v){try{if(String(k||"").toLowerCase()==="authorization")_scNoteAuth(v)}catch{}return _xh.apply(this,arguments)};  }catch{}  setTimeout(()=>{    try{      const raw=sessionStorage.getItem("_wnp_sc_autoplay");      if(!raw)return;      const obj=JSON.parse(raw);      if(!obj||Date.now()-(obj.ts||0)>20000){sessionStorage.removeItem("_wnp_sc_autoplay");return}      let tries=0;      const tm=setInterval(()=>{        tries++;        if(tries>32){clearInterval(tm);sessionStorage.removeItem("_wnp_sc_autoplay");return}        const btn=document.querySelector(".fullListenHero .sc-button-play, .listenEngagement__playButton, .systemPlaylistHero .sc-button-play, .soundTitle__playButton .sc-button-play, .soundList__item .sc-button-play, .audibleTile .sc-button-play, button.sc-button-play");        if(btn&&btn.offsetParent!==null){          clearInterval(tm);          sessionStorage.removeItem("_wnp_sc_autoplay");          if(!btn.classList.contains("sc-button-pause")&&!btn.classList.contains("playing"))btn.click();        }      },300);    }catch{}  },350);}function _ytExtractVid(href){try{const u=new URL(href,location.origin);return u.searchParams.get("v")||""}catch{return""}}function _ytExtractList(href){try{const u=new URL(href,location.origin);return u.searchParams.get("list")||""}catch{return""}}function _ytCleanTxt(s){return String(s||"").replace(/\s+/g," ").trim()}function _ytIsDur(s){return/^\d{1,2}(:\d{2}){1,2}$/.test(s)}function _ytCardTitle(el,link){  const sels=["#video-title","h3 a span","h3 span","h3 a","h3",".yt-lockup-metadata-view-model-wiz__title",".yt-lockup-metadata-view-model__title","a[title]"];  for(const sel of sels){    const n=el.querySelector(sel);    const t=_ytCleanTxt(n?.getAttribute?.("title")||n?.textContent);    if(t&&!_ytIsDur(t))return t;  }  const al=_ytCleanTxt(link?.getAttribute?.("title")||link?.textContent||"");  if(al&&!_ytIsDur(al))return al;  const aria=_ytCleanTxt(el.querySelector("a[aria-label]")?.getAttribute?.("aria-label")||"");  if(aria){return aria.split(/\s+\d+\s*(?:min|godz|sek|hour|min|sec|wyśw|view)/i)[0].trim()}  return""}function _ytCardAuthor(el){  const direct=el.querySelector("#channel-name #text, ytd-channel-name #text, #byline, .ytd-channel-name");  const dt=_ytCleanTxt(direct?.textContent);  if(dt)return dt.split("•")[0].trim();  const rows=el.querySelectorAll(".yt-content-metadata-view-model-wiz__metadata-row, .yt-content-metadata-view-model__metadata-row, yt-content-metadata-view-model [role='text'], yt-content-metadata-view-model span");  for(const r of rows){    const t=_ytCleanTxt(r.textContent);    if(!t||_ytIsDur(t))continue;    if(/wyświetle|views|temu|ago|ogląda|watching/i.test(t))continue;    return t.split("•")[0].trim();  }  return""}function _ytCardDur(el){  const d=el.querySelector("ytd-thumbnail-overlay-time-status-renderer #text, badge-shape .badge-shape-wiz__text, .badge-shape-wiz__text, .yt-badge-shape__text, badge-shape");  const t=_ytCleanTxt(d?.textContent);  return _ytIsDur(t)?t:"";}function _ytGetQueue(){  const e=[];_ytUpNextLinks=[];  try{    const plItems=document.querySelectorAll("ytd-playlist-panel-renderer:not([hidden]) ytd-playlist-panel-video-renderer");    if(plItems.length>0){      for(let i=0;i<plItems.length&&e.length<100;i++){        const el=plItems[i];        const link=el.querySelector("a#wc-endpoint, a[href*='/watch']");        const title=_ytCardTitle(el,link);        if(!title)continue;        const artist=_ytCardAuthor(el);        const dur=_ytCardDur(el);        const sel=el.hasAttribute("selected");        const vid=_ytExtractVid(link?.href||"");        const rawImg=el.querySelector("img")?.src||"";        const img=rawImg.startsWith("http")?rawImg:(vid?`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`:"");        _ytUpNextLinks.push(link||el);        e.push({idx:_ytUpNextLinks.length-1,sel,dur,title,artist,cover:img});      }      return e;    }    const curTitle=De.info.title();    if(curTitle){      const curDurSec=De.info.duration();      const curDur=curDurSec>0?`${Math.floor(curDurSec/60)}:${String(Math.floor(curDurSec%60)).padStart(2,"0")}`:"";      _ytUpNextLinks.push(null);      e.push({idx:0,sel:!0,dur:curDur,title:curTitle,artist:De.info.artist(),cover:De.info.cover()});    }    const recs=document.querySelectorAll("#related ytd-compact-video-renderer, #related yt-lockup-view-model, ytd-watch-next-secondary-results-renderer ytd-compact-video-renderer, ytd-watch-next-secondary-results-renderer yt-lockup-view-model, ytd-rich-item-renderer");    const seenVid=new Set();    for(let i=0;i<recs.length&&e.length<40;i++){      const el=recs[i];      const link=el.querySelector("a[href*='/watch']");      if(!link)continue;      const vid=_ytExtractVid(link.href);      if(vid&&seenVid.has(vid))continue;      const title=_ytCardTitle(el,link);      if(!title)continue;      if(vid)seenVid.add(vid);      const artist=_ytCardAuthor(el);      const dur=_ytCardDur(el);      const rawImg=el.querySelector("img")?.src||"";      const img=rawImg.startsWith("http")?rawImg:(vid?`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`:"");      _ytUpNextLinks.push(link);      e.push({idx:_ytUpNextLinks.length-1,sel:!1,dur,title,artist,cover:img});    }  }catch{}  return e;}function _ytPlayQueue(idx){try{const el=_ytUpNextLinks[idx];if(el){el.click();return!0}}catch{}return!1}function _ytExtractJson(html,marker){
  const pos=html.indexOf(marker);if(pos<0)return null;
  let i=html.indexOf("{",pos);if(i<0)return null;
  let depth=0,inStr=!1,esc=!1;
  for(let j=i;j<html.length&&j<i+4500000;j++){
    const ch=html[j];
    if(inStr){if(esc)esc=!1;else if(ch==="\\")esc=!0;else if(ch==='"')inStr=!1;}
    else{if(ch==='"')inStr=!0;else if(ch==="{")depth++;else if(ch==="}"){depth--;if(depth===0){try{return JSON.parse(html.slice(i,j+1))}catch{return null}}}}
  }
  return null;
}
function _ytRunTxt(o){
  if(!o)return"";
  if(typeof o==="string")return o;
  if(typeof o.content==="string")return o.content;
  if(Array.isArray(o.runs))return o.runs.map(x=>x.text||"").join("");
  return o.simpleText||"";
}
function _ytCookie(name){
  try{
    const m=document.cookie.match(new RegExp("(?:^|;\\s*)"+name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"=([^;]*)"));
    return m?m[1]:"";
  }catch{return""}
}
function _ytSha1Fallback(str){
  const utf8=unescape(encodeURIComponent(str));
  const msg=[];
  for(let i=0;i<utf8.length;i++)msg.push(utf8.charCodeAt(i));
  const bitLen=msg.length*8;
  msg.push(0x80);
  while((msg.length%64)!==56)msg.push(0);
  const hi=Math.floor(bitLen/0x100000000),lo=bitLen>>>0;
  for(let i=24;i>=0;i-=8)msg.push((hi>>>i)&255);
  for(let i=24;i>=0;i-=8)msg.push((lo>>>i)&255);
  let h0=0x67452301,h1=0xEFCDAB89,h2=0x98BADCFE,h3=0x10325476,h4=0xC3D2E1F0;
  const w=new Uint32Array(80);
  const rol=(v,b)=>((v<<b)|(v>>>(32-b)))>>>0;
  for(let off=0;off<msg.length;off+=64){
    for(let i=0;i<16;i++)w[i]=((msg[off+i*4]<<24)|(msg[off+i*4+1]<<16)|(msg[off+i*4+2]<<8)|msg[off+i*4+3])>>>0;
    for(let i=16;i<80;i++)w[i]=rol(w[i-3]^w[i-8]^w[i-14]^w[i-16],1);
    let a=h0,b=h1,c=h2,d=h3,e=h4;
    for(let i=0;i<80;i++){
      let f,k;
      if(i<20){f=(b&c)|((~b)&d);k=0x5A827999}
      else if(i<40){f=b^c^d;k=0x6ED9EBA1}
      else if(i<60){f=(b&c)|(b&d)|(c&d);k=0x8F1BBCDC}
      else{f=b^c^d;k=0xCA62C1D6}
      const t=(rol(a,5)+f+e+k+w[i])>>>0;
      e=d;d=c;c=rol(b,30);b=a;a=t;
    }
    h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;
  }
  return[h0,h1,h2,h3,h4].map(x=>x.toString(16).padStart(8,"0")).join("");
}
async function _ytSha1Hex(str){
  try{
    if(globalThis.crypto?.subtle){
      const buf=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,"0")).join("");
    }
  }catch{}
  return _ytSha1Fallback(str);
}
async function _ytAuthHeader(){
  const origin=location.origin;
  const ts=Math.floor(Date.now()/1000);
  const s0=_ytCookie("SAPISID"),s1=_ytCookie("__Secure-1PAPISID"),s3=_ytCookie("__Secure-3PAPISID");
  const parts=[];
  const main=s0||s3;
  if(main)parts.push(`SAPISIDHASH ${ts}_${await _ytSha1Hex(`${ts} ${main} ${origin}`)}`);
  if(s1)parts.push(`SAPISID1PHASH ${ts}_${await _ytSha1Hex(`${ts} ${s1} ${origin}`)}`);
  if(s3)parts.push(`SAPISID3PHASH ${ts}_${await _ytSha1Hex(`${ts} ${s3} ${origin}`)}`);
  return parts.join(" ");
}
function _ytCfg(k){
  try{return window.ytcfg?.get?.(k)??window.ytcfg?.data_?.[k]}catch{return void 0}
}
async function _ytFetchText(url,timeoutMs=6500){
  const ac=new AbortController();
  const tm=setTimeout(()=>{try{ac.abort()}catch{}},timeoutMs);
  try{
    const res=await fetch(url,{credentials:"include",signal:ac.signal});
    if(!res.ok)return"";
    return await res.text();
  }catch{return""}
  finally{clearTimeout(tm)}
}
async function _ytInnerTube(endpoint,body,timeoutMs=8000){
  const apiKey=_ytCfg("INNERTUBE_API_KEY")||"";
  const isYtm="music.youtube.com"===location.hostname;
  const rawCtx=_ytCfg("INNERTUBE_CONTEXT");
  const clientVer=_ytCfg("INNERTUBE_CONTEXT_CLIENT_VERSION")||_ytCfg("INNERTUBE_CLIENT_VERSION")||rawCtx?.client?.clientVersion||(isYtm?"1.20261201.01.00":"2.20261214.00.00");
  const clientNameNum=String(_ytCfg("INNERTUBE_CONTEXT_CLIENT_NAME")||(isYtm?67:1));
  const ctx=rawCtx&&rawCtx.client?rawCtx:{client:{clientName:isYtm?"WEB_REMIX":"WEB",clientVersion:clientVer,hl:document.documentElement.lang||"pl",gl:"PL"}};
  const auth=await _ytAuthHeader();
  const headers={"Content-Type":"application/json","X-Origin":location.origin,"X-YouTube-Client-Name":clientNameNum,"X-YouTube-Client-Version":String(clientVer)};
  const authUser=_ytCfg("SESSION_INDEX");
  headers["X-Goog-AuthUser"]=String(authUser??"0");
  const pageId=_ytCfg("DELEGATED_SESSION_ID");
  if(pageId)headers["X-Goog-PageId"]=String(pageId);
  const vis=_ytCfg("VISITOR_DATA")||ctx?.client?.visitorData;
  if(vis)headers["X-Goog-Visitor-Id"]=String(vis);
  if(auth)headers["Authorization"]=auth;
  const url=`${location.origin}/youtubei/v1/${endpoint}?prettyPrint=false${apiKey?"&key="+encodeURIComponent(apiKey):""}`;
  const ac=new AbortController();
  const tm=setTimeout(()=>{try{ac.abort()}catch{}},timeoutMs);
  try{
    const res=await fetch(url,{method:"POST",credentials:"include",headers,body:JSON.stringify({context:ctx,...body}),signal:ac.signal});
    if(!res.ok)return null;
    return await res.json();
  }catch{return null}
  finally{clearTimeout(tm)}
}
function _ytVidFromThumb(u){
  const m=String(u||"").match(/i\d*\.ytimg\.com\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//);
  return m?m[1]:"";
}
function _ytPickSrc(arr){
  if(!Array.isArray(arr)||!arr.length)return"";
  let u=(arr.find(x=>(x.width||0)>=120)||arr[arr.length-1])?.url||"";
  if(u.startsWith("//"))u="https:"+u;
  return u.startsWith("http")?u:"";
}
function _ytLockupBadgeTxt(lv){
  const ovs=[...(lv?.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays||[]),...(lv?.contentImage?.thumbnailViewModel?.overlays||[])];
  for(const o of ovs){
    const bs=o?.thumbnailOverlayBadgeViewModel?.thumbnailBadges||o?.thumbnailBottomOverlayViewModel?.badges||[];
    for(const b of bs){
      const t=_ytCleanTxt(b?.thumbnailBadgeViewModel?.text||b?.text);
      if(t)return t;
    }
  }
  return"";
}
function _ytFindContinuations(node,out){
  if(!node||typeof node!=="object"||out.length>=4)return;
  if(Array.isArray(node)){for(const x of node)_ytFindContinuations(x,out);return;}
  if(node.continuationItemViewModel){
    const tok=node.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand?.token;
    if(tok&&!out.includes(tok))out.push(tok);
    return;
  }
  if(node.continuationItemRenderer){
    const tok=node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
    if(tok&&!out.includes(tok))out.push(tok);
    return;
  }
  if(node.nextContinuationData?.continuation){
    const tok=node.nextContinuationData.continuation;
    if(tok&&!out.includes(tok))out.push(tok);
  }
  for(const k of Object.keys(node)){
    if(k==="lockupViewModel"||k==="playlistVideoRenderer"||k==="videoRenderer"||k==="musicResponsiveListItemRenderer")continue;
    _ytFindContinuations(node[k],out);
  }
}
const _ytPlFirstVid=new Map();
function _ytStripVL(id){
  id=String(id||"").trim();
  return id.startsWith("VL")&&id.length>2?id.slice(2):id;
}
function _ytWalkPlaylists(node,cat,out,seen,curList,limit=75){
  if(!node||typeof node!=="object"||out.length>=limit)return;
  if(Array.isArray(node)){for(const x of node)_ytWalkPlaylists(x,cat,out,seen,curList,limit);return;}
  const pushPl=(id,title,sub,cover,firstVid)=>{
    id=_ytStripVL(id);title=_ytCleanTxt(title);
    if(!id||id.length<2||id.startsWith("UC")||id.startsWith("FE")||!title||seen.has(id))return;
    seen.add(id);
    if(cover&&cover.startsWith("//"))cover="https:"+cover;
    const fvid=String(firstVid||"").trim()||_ytVidFromThumb(cover);
    if(fvid&&fvid.length===11&&id!=="WL"&&id!=="LL"&&!_ytPlFirstVid.has(id))_ytPlFirstVid.set(id,fvid);
    out.push({id,cat,active:curList&&id===curList?1:0,title,sub:_ytCleanTxt(sub)||(cat===1?"My Playlist":"YouTube"),cover:cover&&cover.startsWith("http")?cover:""});
  };
  const r=node.gridPlaylistRenderer||node.playlistRenderer||node.radioRenderer||node.compactRadioRenderer||node.compactPlaylistRenderer;
  if(r){
    const ep=r.navigationEndpoint;
    const pid=r.playlistId||ep?.watchEndpoint?.playlistId||ep?.watchPlaylistEndpoint?.playlistId||(ep?.browseEndpoint?.browseId?.startsWith("VL")?ep.browseEndpoint.browseId.slice(2):"")||_ytExtractList(ep?.commandMetadata?.webCommandMetadata?.url||"");
    const t=_ytRunTxt(r.title);
    const sub=_ytRunTxt(r.shortBylineText)||_ytRunTxt(r.longBylineText)||_ytRunTxt(r.videoCountText)||_ytRunTxt(r.videoCountShortText);
    const cov=_ytPickSrc(r.thumbnail?.thumbnails||r.thumbnails?.[0]?.thumbnails);
    const fvid=ep?.watchEndpoint?.videoId||"";
    if(pid&&t)pushPl(pid,t,sub,cov,fvid);
  }
  const ge=node.guideEntryRenderer;
  if(ge){
    const ep=ge.navigationEndpoint;
    const bid=ep?.browseEndpoint?.browseId||"";
    const url=ep?.commandMetadata?.webCommandMetadata?.url||"";
    const pid=(bid.startsWith("VL")?bid.slice(2):"")||_ytExtractList(url);
    const t=_ytRunTxt(ge.formattedTitle);
    if(pid&&t&&pid!=="LM")pushPl(pid,t,"My Playlist","","");
  }
  const mt=node.musicTwoRowItemRenderer;
  if(mt){
    const ep=mt.navigationEndpoint;
    const bid=ep?.browseEndpoint?.browseId||"";
    const pid=ep?.watchPlaylistEndpoint?.playlistId||ep?.watchEndpoint?.playlistId||(bid.startsWith("VL")?bid.slice(2):"");
    const t=_ytRunTxt(mt.title);
    const sub=_ytRunTxt(mt.subtitle);
    const cov=_ytPickSrc(mt.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails);
    if(pid&&t)pushPl(pid,t,sub,cov,ep?.watchEndpoint?.videoId||"");
  }
  const lv=node.lockupViewModel;
  if(lv){
    const ct=String(lv.contentType||"");
    const isPl=ct==="LOCKUP_CONTENT_TYPE_PLAYLIST"||ct==="LOCKUP_CONTENT_TYPE_PODCAST"||ct==="LOCKUP_CONTENT_TYPE_MIX"||ct==="LOCKUP_CONTENT_TYPE_STATION"||ct==="LOCKUP_CONTENT_TYPE_COURSE";
    const ep=lv.rendererContext?.commandContext?.onTap?.innertubeCommand;
    const md=lv.metadata?.lockupMetadataViewModel;
    const rows=md?.metadata?.contentMetadataViewModel?.metadataRows||[];
    let cmdPid="";
    for(const rw of rows){
      for(const pt of(rw?.metadataParts||[])){
        for(const cr of(pt?.text?.commandRuns||[])){
          const b2=cr?.onTap?.innertubeCommand?.browseEndpoint?.browseId||"";
          if(b2.startsWith("VL")){cmdPid=b2.slice(2);break}
          const u2=cr?.onTap?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url||"";
          const l2=_ytExtractList(u2);
          if(l2){cmdPid=l2;break}
        }
        if(cmdPid)break;
      }
      if(cmdPid)break;
    }
    const rawPid=ep?.watchEndpoint?.playlistId||ep?.watchPlaylistEndpoint?.playlistId||(ep?.browseEndpoint?.browseId?.startsWith("VL")?ep.browseEndpoint.browseId.slice(2):"")||_ytExtractList(ep?.commandMetadata?.webCommandMetadata?.url||"")||cmdPid||(isPl?_ytStripVL(lv.contentId):"");
    const pid=_ytStripVL(rawPid);
    const looksPl=isPl||/^(PL|RD|OLAK|UU|FL|LM)/.test(pid)||pid==="WL"||pid==="LL";
    if(pid&&looksPl&&(ct!=="LOCKUP_CONTENT_TYPE_VIDEO"||pid.startsWith("RD"))){
      const t=_ytRunTxt(md?.title);
      let metaSub="";
      for(const rw of rows){
        const p0=_ytCleanTxt(_ytRunTxt(rw?.metadataParts?.[0]?.text));
        if(p0&&!/^(wyświetl całą playlistę|view full playlist|prywatna|publiczna|niepubliczna|private|public|unlisted)$/i.test(p0)){metaSub=p0;break}
      }
      const badge=_ytLockupBadgeTxt(lv);
      const sub=metaSub&&badge&&!metaSub.includes(badge)&&!/^\d{1,2}(:\d{2}){1,2}$/.test(badge)?`${metaSub} • ${badge}`:(metaSub||(!/^\d{1,2}(:\d{2}){1,2}$/.test(badge)?badge:""));
      const ci=lv.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources||lv.contentImage?.thumbnailViewModel?.image?.sources||[];
      const cov=_ytPickSrc(ci);
      if(t)pushPl(pid,t,sub,cov,ep?.watchEndpoint?.videoId||"");
    }
  }
  for(const k of Object.keys(node)){
    if(k==="gridPlaylistRenderer"||k==="playlistRenderer"||k==="radioRenderer"||k==="compactRadioRenderer"||k==="compactPlaylistRenderer"||k==="guideEntryRenderer"||k==="musicTwoRowItemRenderer"||k==="lockupViewModel")continue;
    _ytWalkPlaylists(node[k],cat,out,seen,curList,limit);
  }
}
function _ytExtractPlaylistVideos(resp,seenVid){
  const rows=[];
  const conts=[];
  const roots=[];
  if(resp?.contents)roots.push(resp.contents);
  if(resp?.onResponseReceivedActions)roots.push(resp.onResponseReceivedActions);
  if(resp?.onResponseReceivedEndpoints)roots.push(resp.onResponseReceivedEndpoints);
  if(resp?.continuationContents)roots.push(resp.continuationContents);
  if(!roots.length&&resp)roots.push(resp);
  const badTitle=t=>!t||/^\[(deleted|private|usunięty|film prywatny|unavailable)/i.test(t);
  const walk=n=>{
    if(!n||typeof n!=="object")return;
    if(Array.isArray(n)){for(const x of n)walk(x);return;}
    if(n.continuationItemViewModel){
      const tok=n.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand?.token;
      if(tok&&!conts.includes(tok))conts.push(tok);
      return;
    }
    if(n.continuationItemRenderer){
      const tok=n.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
      if(tok&&!conts.includes(tok))conts.push(tok);
      return;
    }
    if(n.nextContinuationData?.continuation){
      const tok=n.nextContinuationData.continuation;
      if(tok&&!conts.includes(tok))conts.push(tok);
    }
    const pv=n.playlistVideoRenderer;
    if(pv){
      const vid=String(pv.videoId||"").trim();
      const t=_ytCleanTxt(_ytRunTxt(pv.title));
      if(vid&&!seenVid.has(vid)&&!badTitle(t)&&pv.isPlayable!==!1){
        seenVid.add(vid);
        const a=_ytCleanTxt(_ytRunTxt(pv.shortBylineText)||_ytRunTxt(pv.longBylineText)).split("•")[0].trim();
        const dTxt=_ytCleanTxt(_ytRunTxt(pv.lengthText));
        const dur=_ytIsDur(dTxt)?dTxt:"";
        const cov=_ytPickSrc(pv.thumbnail?.thumbnails)||`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
        rows.push({vid,title:t,artist:a,dur,cover:cov});
      }
      return;
    }
    const lv=n.lockupViewModel;
    if(lv){
      const ct=String(lv.contentType||"");
      const ep=lv.rendererContext?.commandContext?.onTap?.innertubeCommand;
      const vid=String(ep?.watchEndpoint?.videoId||(ct==="LOCKUP_CONTENT_TYPE_VIDEO"?lv.contentId:"")||"").trim();
      if(vid&&vid.length===11&&!seenVid.has(vid)&&(!ct||ct==="LOCKUP_CONTENT_TYPE_VIDEO")){
        const md=lv.metadata?.lockupMetadataViewModel;
        const t=_ytCleanTxt(_ytRunTxt(md?.title));
        if(!badTitle(t)){
          seenVid.add(vid);
          const a=_ytCleanTxt(_ytRunTxt(md?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text)).split("•")[0].trim();
          const bTxt=_ytLockupBadgeTxt(lv);
          const dur=_ytIsDur(bTxt)?bTxt:"";
          const cov=_ytPickSrc(lv.contentImage?.thumbnailViewModel?.image?.sources)||`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
          rows.push({vid,title:t,artist:a,dur,cover:cov});
        }
      }
      return;
    }
    const mr=n.musicResponsiveListItemRenderer;
    if(mr){
      if(mr.musicItemRendererDisplayPolicy==="MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT")return;
      const vid=String(mr.playlistItemData?.videoId||mr.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId||mr.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId||"").trim();
      const t=_ytCleanTxt(_ytRunTxt(mr.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text));
      if(vid&&!seenVid.has(vid)&&!badTitle(t)){
        seenVid.add(vid);
        const a=_ytCleanTxt(_ytRunTxt(mr.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text)).split("•")[0].trim();
        const dTxt=_ytCleanTxt(_ytRunTxt(mr.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text));
        const dur=_ytIsDur(dTxt)?dTxt:"";
        const cov=_ytPickSrc(mr.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails)||`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
        rows.push({vid,title:t,artist:a,dur,cover:cov});
      }
      return;
    }
    for(const k of Object.keys(n))walk(n[k]);
  };
  for(const rt of roots)walk(rt);
  return{rows,nextTok:conts[0]||""};
}
function _ytSpaNavigate(endpoint,fallbackUrl){
  const prevHref=location.href;
  try{
    const app=document.querySelector("ytd-app");
    if(app&&endpoint){
      app.dispatchEvent(new CustomEvent("yt-navigate",{bubbles:!0,composed:!0,detail:{endpoint}}));
      setTimeout(()=>{try{if(location.href===prevHref)location.href=fallbackUrl}catch{}},600);
      return!0;
    }
  }catch{}
  location.href=fallbackUrl;
  return!0;
}
function _scBgImg(el){  try{    const img=el?.querySelector?.("img[src^='http']");    if(img?.src)return img.src.replace("-large.","-t200x200.");    const sp=el?.querySelector?.("[style*='background-image']");    const st=sp?.style?.backgroundImage||"";    const m=st.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/i);    if(m)return m[1].replace("-large.","-t200x200.");  }catch{}  return""}function _scArt(u){  if(!u||typeof u!=="string")return"";  let s=u.trim();  if(s.startsWith("//"))s="https:"+s;  if(!s.startsWith("http"))return"";  return s.replace("-large.","-t200x200.").replace("-t50x50.","-t200x200.").replace("-badge.","-t200x200.");}function _scPathFromUrl(u){  try{    const x=new URL(u,"https://soundcloud.com");    if("soundcloud.com"!==x.hostname&&!x.hostname.endsWith(".soundcloud.com"))return"";    const p=x.pathname.replace(/\/+$/,"");    return/^\/(?![/\\])/.test(p)?p:"";  }catch{return""}}async function _scEnsureClient(){  if(!_scAuth){    try{      const m=document.cookie.match(/(?:^|;\s*)oauth_token=([^;]+)/);      if(m)_scAuth="OAuth "+decodeURIComponent(m[1]);    }catch{}  }  if(!_scClientId){    try{      const entries=performance.getEntriesByType("resource")||[];      for(let i=entries.length-1;i>=0;i--){        const m=String(entries[i].name||"").match(/[?&]client_id=([a-zA-Z0-9_-]{16,64})/);        if(m){_scClientId=m[1];break}      }    }catch{}  }  if(!_scClientId){    try{      const scripts=Array.from(document.querySelectorAll("script[src*='sndcdn.com/assets/']")).slice(-6).reverse();      for(const sc of scripts){        const r=await fetch(sc.src);        if(!r.ok)continue;        const tx=await r.text();        const m=tx.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9_-]{20,40})["']/);        if(m){_scClientId=m[1];break}      }    }catch{}  }  return _scClientId;}async function _scApi(path){  const cid=await _scEnsureClient();  if(!cid)return null;  const sep=path.includes("?")?"&":"?";  const url="https://api-v2.soundcloud.com"+path+sep+"client_id="+encodeURIComponent(cid);  const opts={headers:{Accept:"application/json"}};  if(_scAuth)opts.headers.Authorization=_scAuth;  try{    let r=await fetch(url,opts);    if(401===r.status&&_scAuth){_scAuth="";delete opts.headers.Authorization;r=await fetch(url,opts)}    if(!r.ok)return null;    return await r.json();  }catch{return null}}function _scGetQueue(){  const e=[];_scQueueBtns=[];  try{    const qItems=document.querySelectorAll("li.queueItemView, li[class*='queueItemView'], .queue__itemsContainer .queueItemView");    if(qItems.length>0){      for(let i=0;i<qItems.length&&e.length<100;i++){        const el=qItems[i];        const tEl=el.querySelector(".queueItemView__title a, .queueItemView__title, a[class*='title']");        const title=_ytCleanTxt(tEl?.textContent||tEl?.getAttribute?.("title"));        if(!title)continue;        const aEl=el.querySelector(".queueItemView__username a, .queueItemView__username, a[class*='username']");        const artist=_ytCleanTxt(aEl?.textContent);        const dEl=el.querySelector(".queueItemView__duration, [class*='duration']");        const dTxt=_ytCleanTxt(dEl?.textContent);        const dur=_ytIsDur(dTxt)?dTxt:"";        const sel=el.classList.contains("m-active")||el.classList.contains("active")||!!el.querySelector(".sc-button-pause, .playing");        const cover=_scBgImg(el);        const btn=el.querySelector(".queueItemView__playButton, button.sc-button-play, button[class*='play'], .queueItemView__title a")||el;        _scQueueBtns.push(btn);        e.push({idx:_scQueueBtns.length-1,sel,dur,title,artist,cover});      }      if(e.length>0)return e;    }    const curTitle=de.info.title();    if(curTitle){      const curDurSec=de.info.duration();      const curDur=curDurSec>0?`${Math.floor(curDurSec/60)}:${String(Math.floor(curDurSec%60)).padStart(2,"0")}`:"";      _scQueueBtns.push(null);      e.push({idx:0,sel:!0,dur:curDur,title:curTitle,artist:de.info.artist(),cover:de.info.cover()});    }    const rows=document.querySelectorAll(".trackList__item, .systemPlaylistTrackList__item, .soundList__item, .searchList__item");    const seenT=new Set([curTitle.toLowerCase()]);    for(let i=0;i<rows.length&&e.length<50;i++){      const el=rows[i];      const title=_ytCleanTxt(el.querySelector(".trackItem__trackTitle, .soundTitle__title span, .soundTitle__title, a.soundTitle__title")?.textContent);      if(!title||seenT.has(title.toLowerCase()))continue;      const btn=el.querySelector("button.sc-button-play, a.sc-button-play, .trackItem__number, .soundTitle__playButton button");      if(!btn)continue;      seenT.add(title.toLowerCase());      const artist=_ytCleanTxt(el.querySelector(".trackItem__username, .soundTitle__usernameText, .soundTitle__username")?.textContent);      const dTxt=_ytCleanTxt(el.querySelector(".trackItem__duration, .soundBadge__duration")?.textContent);      const dur=_ytIsDur(dTxt)?dTxt:"";      const cover=_scBgImg(el);      _scQueueBtns.push(btn);      e.push({idx:_scQueueBtns.length-1,sel:!1,dur,title,artist,cover});    }  }catch{}  return e;}function _scPlayQueue(idx){  try{    const btn=_scQueueBtns[idx];    if(btn){btn.click();return!0}  }catch{}  return!1;}async function _scGetPlaylists(){  const mine=[],sc=[],seen=new Set();  const curPath=location.pathname.replace(/\/+$/,"");  const pushPl=(arr,cat,path,title,sub,cover)=>{    if(!path||!title)return;    const id="sc:"+path;    if(seen.has(id))return;    seen.add(id);    arr.push({id,cat,active:curPath===path?1:0,title:_ytCleanTxt(title),sub:_ytCleanTxt(sub)||(cat===1?"My Playlist":"SoundCloud"),cover:_scArt(cover)});  };  let likeArt="";  try{    const lk=await _scApi("/me/track_likes?limit=1");    const t0=lk?.collection?.[0]?.track;    likeArt=t0?.artwork_url||t0?.user?.avatar_url||"";  }catch{}  pushPl(mine,1,"/you/likes","Liked Songs","SoundCloud • Liked",likeArt);  try{    const lib=await _scApi("/me/library/all?limit=50&linked_partitioning=1");    for(const it of(lib?.collection||[])){      const pl=it?.playlist||((it?.kind==="playlist"||it?.type?.includes?.("playlist"))?it:null);      if(!pl)continue;      const p=_scPathFromUrl(pl.permalink_url);      if(!p)continue;      const sub=pl.track_count?`${pl.track_count} tracks`:(pl.user?.username||"My Playlist");      const cov=pl.artwork_url||pl.calculated_artwork_url||pl.tracks?.[0]?.artwork_url||pl.user?.avatar_url||"";      pushPl(mine,1,p,pl.title,sub,cov);    }  }catch{}  try{    const mpl=await _scApi("/me/playlists?limit=50&linked_partitioning=1");    for(const pl of(mpl?.collection||[])){      const p=_scPathFromUrl(pl?.permalink_url);      if(!p)continue;      const sub=pl.track_count?`${pl.track_count} tracks`:(pl.user?.username||"My Playlist");      const cov=pl.artwork_url||pl.calculated_artwork_url||pl.tracks?.[0]?.artwork_url||pl.user?.avatar_url||"";      pushPl(mine,1,p,pl.title,sub,cov);    }  }catch{}  try{    const mx=await _scApi("/mixed-selections?limit=25&linked_partitioning=1");    for(const sel of(mx?.collection||[])){      const sTitle=_ytCleanTxt(sel?.title||"SoundCloud");      const list=sel?.items?.collection||[];      for(const pl of list){        const p=_scPathFromUrl(pl?.permalink_url);        if(!p)continue;        const cov=pl.artwork_url||pl.calculated_artwork_url||pl.tracks?.[0]?.artwork_url||pl.user?.avatar_url||"";        pushPl(sc,2,p,pl.title||sTitle,sTitle||"Mix • SoundCloud",cov);      }    }  }catch{}  try{    const hist=await _scApi("/me/play-history/contexts?limit=20");    for(const it of(hist?.collection||[])){      const pl=it?.playlist||it?.system_playlist;      if(!pl)continue;      const p=_scPathFromUrl(pl.permalink_url);      if(!p)continue;      const cov=pl.artwork_url||pl.calculated_artwork_url||pl.tracks?.[0]?.artwork_url||pl.user?.avatar_url||"";      pushPl(sc,2,p,pl.title,"Recently played • SoundCloud",cov);    }  }catch{}  try{    document.querySelectorAll("a[href*='/sets/'], a[href*='/discover/sets/']").forEach(a=>{      const p=_scPathFromUrl(a.href);      if(!p)return;      const card=a.closest(".playableTile, .audibleTile, .sound, .collectionSection__item, li")||a.parentElement;      const t=_ytCleanTxt(a.textContent||a.getAttribute("title")||card?.querySelector?.(".playableTile__mainHeading, .soundTitle__title")?.textContent);      if(!t||t.length<2)return;      const cat=p.startsWith("/discover/")?2:1;      pushPl(cat===1?mine:sc,cat,p,t,cat===1?"My Playlist":"SoundCloud",_scBgImg(card));    });  }catch{}  return[...mine.slice(0,60),...sc.slice(0,80)];}function _scPlayPlaylist(pid){  if("string"!==typeof pid||!pid.startsWith("sc:"))return!1;  const path=_scPathFromUrl("https://soundcloud.com"+pid.slice(3));  if(!path)return!1;  try{    const url="https://soundcloud.com"+path;    sessionStorage.setItem("_wnp_sc_autoplay",JSON.stringify({path,ts:Date.now()}));    const prev=location.pathname;    const oldBtn=document.querySelector(".fullListenHero .sc-button-play, .listenEngagement__playButton, .systemPlaylistHero .sc-button-play, .soundTitle__playButton .sc-button-play, .soundList__item .sc-button-play");    const a=document.createElement("a");    a.href=path;a.style.display="none";    document.body.appendChild(a);    a.click();    a.remove();    setTimeout(()=>{      if(location.pathname===prev){        location.href=url;      }else{        let tries=0;        const tm=setInterval(()=>{          tries++;          if(tries>32){clearInterval(tm);sessionStorage.removeItem("_wnp_sc_autoplay");return}          const btn=document.querySelector(".fullListenHero .sc-button-play, .listenEngagement__playButton, .systemPlaylistHero .sc-button-play, .soundTitle__playButton .sc-button-play, .soundList__item .sc-button-play, .audibleTile .sc-button-play, button.sc-button-play");          if(btn&&(btn!==oldBtn||tries>=5)&&btn.offsetParent!==null){            clearInterval(tm);            sessionStorage.removeItem("_wnp_sc_autoplay");            if(!btn.classList.contains("sc-button-pause")&&!btn.classList.contains("playing"))btn.click();          }        },300);      }    },600);    return!0;  }catch{return!1}}let _spQueueEntries=[],_spLikedUris=[];
function _spNavAndPlay(path){
  try{
    sessionStorage.setItem("_wnp_sp_autoplay",JSON.stringify({path,ts:Date.now()}));
    const hist=Se()?.History;
    if(typeof hist?.push==="function"){
      hist.push(path);
      let tries=0;
      const tm=setInterval(()=>{
        tries++;
        if(tries>30){clearInterval(tm);sessionStorage.removeItem("_wnp_sp_autoplay");return}
        const btn=document.querySelector('[data-testid="action-bar-row"] [data-testid="play-button"], main [data-testid="play-button"]');
        if(btn&&btn.offsetParent!==null){
          clearInterval(tm);
          sessionStorage.removeItem("_wnp_sp_autoplay");
          const lbl=String(btn.getAttribute("aria-label")||"");
          if(!/pause|wstrzymaj|pauza/i.test(lbl))btn.click();
        }
      },280);
      return!0;
    }
    location.href="https://open.spotify.com"+path;
    return!0;
  }catch{return!1}
}
function _spNormTrack(tr){
  if(!tr||typeof tr!=="object")return null;
  const uri=String(tr.uri||"").trim();
  const title=_ytCleanTxt(tr.name||tr.metadata?.title);
  if(!title)return null;
  let artist="";
  if(Array.isArray(tr.artists)&&tr.artists.length)artist=_ytCleanTxt(tr.artists.map(a=>a?.name).filter(Boolean).join(", "));
  else if(tr.metadata?.artist_name)artist=_ytCleanTxt(tr.metadata.artist_name);
  else if(tr.show?.name)artist=_ytCleanTxt(tr.show.name);
  const durMs=Number(tr.duration_ms||tr.duration?.milliseconds||tr.metadata?.duration||0);
  const dur=_spFmtMs(durMs);
  const cover=_spPickImg(tr.album?.images||tr.images,!1)||_spImgUrl(tr.metadata?.image_url||tr.metadata?.image_small_url||tr.metadata?.image_large_url);
  return{uri,uid:String(tr.uid||""),title,artist,dur,cover};
}
async function _spGetQueue(){
  const out=[];_spQueueEntries=[];
  const seenKey=new Set();
  const ctxUri=String(Se()?.PlayerAPI?._state?.context?.uri||"");
  const pushRow=(t,sel,domRow=null)=>{
    if(!t||!t.title)return;
    const key=t.uid||(t.uri?`${t.uri}:${out.length}`:`${t.title}|${t.artist}`);
    if(seenKey.has(key))return;
    seenKey.add(key);
    _spQueueEntries.push({uri:t.uri||"",uid:t.uid||"",ctxUri,domRow});
    out.push({idx:out.length,sel:Boolean(sel),dur:t.dur||"",title:t.title,artist:t.artist||"",cover:t.cover||""});
  };
  try{
    const api=Se()?.PlayerAPI;
    const st=api?._state;
    if(st?.item){
      const cur=_spNormTrack(st.item);
      if(cur)pushRow(cur,!0);
    }
    let nexts=[];
    if(typeof api?.getQueue==="function"){
      try{
        const q=await api.getQueue();
        if(Array.isArray(q?.queued))nexts.push(...q.queued);
        if(Array.isArray(q?.nextUp))nexts.push(...q.nextUp);
      }catch{}
    }
    if(nexts.length===0&&Array.isArray(st?.nextItems))nexts.push(...st.nextItems);
    for(const it of nexts){
      if(out.length>=120)break;
      const t=_spNormTrack(it);
      if(t)pushRow(t,!1);
    }
  }catch{}
  if(out.length<=1){
    try{
      const q=await _spApi("/me/player/queue","GET",null,5500);
      if(q){
        if(out.length===0&&q.currently_playing){
          const cur=_spNormTrack(q.currently_playing);
          if(cur)pushRow(cur,!0);
        }
        if(Array.isArray(q.queue)){
          for(const it of q.queue){
            if(out.length>=120)break;
            const t=_spNormTrack(it);
            if(t)pushRow(t,!1);
          }
        }
      }
    }catch{}
  }
  if(out.length===0){
    const curTitle=fe.info.title();
    if(curTitle){
      const curDurSec=fe.info.duration();
      const curDur=curDurSec>0?_spFmtMs(curDurSec*1000):"";
      pushRow({uri:Se()?.PlayerAPI?._state?.item?.uri||"",uid:"",title:curTitle,artist:fe.info.artist(),dur:curDur,cover:fe.info.cover()},!0);
    }
  }
  if(out.length<=1){
    try{
      const rows=document.querySelectorAll('[data-testid="tracklist-row"]');
      const curT=fe.info.title().toLowerCase();
      for(let i=0;i<rows.length&&out.length<60;i++){
        const el=rows[i];
        const link=el.querySelector('a[href*="/track/"], a[href*="/episode/"]');
        const title=_ytCleanTxt(link?.textContent||el.querySelector('[dir="auto"]')?.textContent);
        if(!title||title.toLowerCase()===curT)continue;
        const m=String(link?.getAttribute?.("href")||"").match(/\/(track|episode)\/([A-Za-z0-9]+)/);
        const uri=m?`spotify:${m[1]}:${m[2]}`:"";
        const artist=_ytCleanTxt(Array.from(el.querySelectorAll('a[href*="/artist/"]')).map(a=>a.textContent?.trim()).filter(Boolean).join(", "));
        const durEl=Array.from(el.querySelectorAll('div, span')).reverse().find(n=>_ytIsDur(_ytCleanTxt(n.textContent)));
        const dur=durEl?_ytCleanTxt(durEl.textContent):"";
        const cover=el.querySelector("img[src^='http']")?.src||"";
        pushRow({uri,uid:"",title,artist,dur,cover},!1,el);
      }
    }catch{}
  }
  return out;
}
async function _spPlayQueue(idx){
  const i=parseInt(idx,10);
  if(isNaN(i)||i<0||i>=_spQueueEntries.length)return!1;
  const entry=_spQueueEntries[i];
  if(!entry)return!1;
  const api=Se()?.PlayerAPI;
  if(i===1&&typeof api?.skipToNext==="function"){
    try{await api.skipToNext();return!0}catch{}
  }
  if(api&&typeof api.play==="function"){
    try{
      if(entry.ctxUri&&(entry.uid||entry.uri)){
        await api.play({uri:entry.ctxUri},{},{skipTo:entry.uid?{uid:entry.uid}:{uri:entry.uri}});
        return!0;
      }
      if(entry.uri){
        await api.play({uri:entry.uri},{},{});
        return!0;
      }
    }catch{}
  }
  if(entry.uri){
    const uris=_spQueueEntries.slice(i,i+40).map(x=>x.uri).filter(u=>u.startsWith("spotify:track:")||u.startsWith("spotify:episode:"));
    const body=entry.ctxUri&&entry.ctxUri.startsWith("spotify:")&&!entry.ctxUri.includes(":collection")?{context_uri:entry.ctxUri,offset:{uri:entry.uri}}:(uris.length?{uris}:{uris:[entry.uri]});
    const r=await _spApi("/me/player/play","PUT",body,5500);
    if(r)return!0;
  }
  if(entry.domRow){
    try{
      const btn=entry.domRow.querySelector('button[aria-label*="Play" i], button[aria-label*="Odtwórz" i], button[data-testid="play-button"]');
      if(btn){btn.click();return!0}
      entry.domRow.dispatchEvent(new MouseEvent("dblclick",{bubbles:!0,cancelable:!0}));
      return!0;
    }catch{}
  }
  if(entry.uri){
    const m=entry.uri.match(/^spotify:(track|episode):([A-Za-z0-9]+)$/);
    if(m)return _spNavAndPlay(`/${m[1]}/${m[2]}`);
  }
  return!1;
}
async function _spGetLiked(force=0){
  const f=Boolean(force);
  const curUri=String(Se()?.PlayerAPI?._state?.item?.uri||"");
  const curTitle=fe.info.title().toLowerCase();
  const fmt=arr=>{
    const known=Boolean(curUri)&&arr.some(it=>it.uri===curUri); // else by title: Spotify may play another copy of the track
    return arr.map((it,i)=>({idx:i,sel:known?it.uri===curUri:Boolean(curTitle&&it.title.toLowerCase()===curTitle),dur:it.dur||"",title:it.title||"",artist:it.artist||"",cover:it.cover||""}));
  };
  if(!f&&_ytLikedCache.items.length>0&&Date.now()-_ytLikedCache.ts<3e5){
    return fmt(_ytLikedCache.items);
  }
  const t0=Date.now();
  const out=[],uris=[],seen=new Set();
  const pushTrack=tr=>{
    const t=_spNormTrack(tr);
    if(!t||!t.title)return;
    const key=t.uri||`${t.title}|${t.artist}`;
    if(seen.has(key))return;
    seen.add(key);
    if(t.uri)_spLikedUriSet.add(t.uri);
    uris.push(t.uri||"");
    out.push(t);
  };
  let gotViaLib=!1;
  try{
    const lib=Se()?.LibraryAPI;
    if(typeof lib?.getTracks==="function"){
      for(let off=0;off<2000&&(Date.now()-t0)<11000;off+=200){
        const r=await lib.getTracks({offset:off,limit:200});
        const items=r?.items||r?.tracks||[];
        if(!Array.isArray(items)||!items.length)break;
        gotViaLib=!0;
        for(const x of items)pushTrack(x?.track||x);
        if(off===0&&out.length>0){
          _spLikedUris=uris.slice();
          _ytLikedCache={ts:Date.now(),items:out.slice(),vids:uris.slice()};
          try{window.postMessage({type:"wnp-liked-push",items:fmt(out)},window.location.origin)}catch{}
        }
        if(items.length<200||(r?.totalLength&&out.length>=r.totalLength))break;
      }
    }
  }catch{}
  if(!gotViaLib||out.length===0){
    try{
      for(let off=0;off<1000&&(Date.now()-t0)<11500;off+=50){
        const r=await _spApi(`/me/tracks?limit=50&offset=${off}`,"GET",null,6500);
        const items=r?.items||[];
        if(!Array.isArray(items)||!items.length)break;
        for(const x of items)pushTrack(x?.track||x);
        if(off===0&&out.length>0){
          _spLikedUris=uris.slice();
          _ytLikedCache={ts:Date.now(),items:out.slice(),vids:uris.slice()};
          try{window.postMessage({type:"wnp-liked-push",items:fmt(out)},window.location.origin)}catch{}
        }
        if(!r.next||items.length<50)break;
      }
    }catch{}
  }
  _spLikedUris=uris.slice();
  _ytLikedCache={ts:Date.now(),items:out.slice(),vids:uris.slice()};
  return fmt(out);
}
async function _spPlayLiked(idx){
  const i=parseInt(idx,10);
  if(isNaN(i)||i<0||i>=_spLikedUris.length)return!1;
  const uri=_spLikedUris[i];
  if(!uri)return!1;
  const api=Se()?.PlayerAPI;
  const uid=await _spGetUserId();
  const collUri=uid?`spotify:user:${uid}:collection`:"";
  if(api&&typeof api.play==="function"){
    try{
      if(collUri){await api.play({uri:collUri},{},{skipTo:{uri}});return!0}
      await api.play({uri},{},{});
      return!0;
    }catch{}
  }
  const batch=_spLikedUris.slice(i,i+50).filter(u=>u.startsWith("spotify:track:"));
  if(batch.length){
    const r=await _spApi("/me/player/play","PUT",{uris:batch},5500);
    if(r)return!0;
  }
  const m=uri.match(/^spotify:track:([A-Za-z0-9]+)$/);
  if(m)return _spNavAndPlay(`/track/${m[1]}`);
  return!1;
}
async function _spGetPlaylists(force=0){
  const f=Boolean(force);
  const curCtx=String(Se()?.PlayerAPI?._state?.context?.uri||"");
  if(!f&&_ytPlCache.items.length>0&&Date.now()-_ytPlCache.ts<30000){
    return _ytPlCache.items.map(p=>({...p,active:curCtx&&p.id==="sp:"+curCtx?1:(p.id==="sp:collection"&&curCtx.endsWith(":collection")?1:0)}));
  }
  const mine=[],sp=[],seen=new Set();
  const pushPl=(arr,cat,uri,title,sub,cover)=>{
    uri=String(uri||"").trim();title=_ytCleanTxt(title);
    if(!uri||!title)return;
    const id="sp:"+uri;
    if(seen.has(id))return;
    seen.add(id);
    const active=curCtx&&(uri===curCtx||(uri==="collection"&&curCtx.endsWith(":collection")))?1:0;
    arr.push({id,cat,active,title,sub:_ytCleanTxt(sub)||(cat===1?"My Playlist":"Spotify"),cover:_spImgUrl(cover)});
  };
  const likedCount=_ytLikedCache.items.length;
  const likedCov=_ytLikedCache.items[0]?.cover||"";
  pushPl(mine,1,"collection","Liked Songs",likedCount>0?`Spotify • ${likedCount} tracks`:"Spotify • Liked",likedCov);

  const classifyAndPush=(uri,name,ownerId,ownerName,count,images)=>{
    if(!uri||!name)return;
    const isSp=String(ownerId||"").toLowerCase()==="spotify"||String(ownerName||"").toLowerCase()==="spotify";
    const sub=count>0?`${count} tracks`:(ownerName||(isSp?"Spotify":"My Playlist"));
    const cov=_spPickImg(images,!1);
    pushPl(isSp?sp:mine,isSp?2:1,uri,name,sub,cov);
  };
  try{
    const rl=Se()?.RootlistAPI;
    if(typeof rl?.getContents==="function"){
      const res=await rl.getContents({flattenTree:!0});
      const walkRl=items=>{
        if(!Array.isArray(items))return;
        for(const it of items){
          if(!it)continue;
          if(it.type==="folder"&&Array.isArray(it.items)){walkRl(it.items);continue}
          if(it.uri&&(it.type==="playlist"||it.uri.startsWith("spotify:playlist:"))){
            classifyAndPush(it.uri,it.name,it.owner?.username,it.owner?.displayName,Number(it.totalLength||0),it.images);
          }
        }
      };
      walkRl(res?.items);
    }
  }catch{}
  try{
    for(let off=0;off<100;off+=50){
      const res=await _spApi(`/me/playlists?limit=50&offset=${off}`,"GET",null,6500);
      const items=res?.items||[];
      if(!Array.isArray(items)||!items.length)break;
      for(const pl of items){
        if(!pl?.uri||!pl?.name)continue;
        classifyAndPush(pl.uri,pl.name,pl.owner?.id,pl.owner?.display_name,Number(pl.tracks?.total||0),pl.images);
      }
      if(!res.next||items.length<50)break;
    }
  }catch{}
  if(sp.length<8){
    try{
      const feat=await _spApi("/browse/featured-playlists?limit=25&locale=pl_PL","GET",null,5500);
      const list=feat?.playlists?.items||[];
      for(const pl of list){
        if(!pl?.uri||!pl?.name)continue;
        pushPl(sp,2,pl.uri,pl.name,pl.tracks?.total?`${pl.tracks.total} tracks`:"Featured • Spotify",_spPickImg(pl.images,!1));
      }
    }catch{}
  }
  try{
    document.querySelectorAll('a[href*="/playlist/"]').forEach(a=>{
      const m=String(a.getAttribute("href")||"").match(/\/playlist\/([A-Za-z0-9]+)/);
      if(!m)return;
      const uri="spotify:playlist:"+m[1];
      const card=a.closest('[data-testid="rootlist-item"], [role="listitem"], [data-testid="component-shelf"] > div > div, section > div > div')||a.parentElement;
      const title=_ytCleanTxt(a.getAttribute("title")||a.getAttribute("aria-label")||a.textContent||card?.querySelector?.('[dir="auto"]')?.textContent);
      if(!title||title.length<2)return;
      const inNav=!!a.closest("nav, aside, [data-testid='left-sidebar']");
      const cov=card?.querySelector?.("img[src^='http']")?.src||"";
      pushPl(inNav?mine:sp,inNav?1:2,uri,title,inNav?"My Playlist":"Spotify",cov);
    });
  }catch{}
  const out=[...mine.slice(0,65),...sp.slice(0,80)];
  if(out.length)_ytPlCache={ts:Date.now(),items:out};
  return out;
}
async function _spPlayPlaylist(pid){
  if(!pid||!pid.startsWith("sp:"))return!1;
  const raw=pid.slice(3);
  if(!raw)return!1;
  let uri=raw;
  if(raw==="collection"){
    const uid=await _spGetUserId();
    uri=uid?`spotify:user:${uid}:collection`:"spotify:collection:tracks";
  }
  const api=Se()?.PlayerAPI;
  if(api&&typeof api.play==="function"){
    try{await api.play({uri},{},{});return!0}catch{}
  }
  if(raw==="collection"&&_spLikedUris.length>0){
    const r=await _spApi("/me/player/play","PUT",{uris:_spLikedUris.slice(0,50)},5500);
    if(r)return!0;
  }else if(uri.startsWith("spotify:")){
    const r=await _spApi("/me/player/play","PUT",{context_uri:uri},5500);
    if(r)return!0;
  }
  if(raw==="collection")return _spNavAndPlay("/collection/tracks");
  const m=uri.match(/^spotify:(playlist|album):([A-Za-z0-9]+)$/);
  if(m)return _spNavAndPlay(`/${m[1]}/${m[2]}`);
  return!1;
}
let _ytPlCache={ts:0,items:[]},_ytPlPromise=null;
let _ytLikedCache={ts:0,items:[],vids:[]},_ytLikedPromise=null,_scLikedPaths=[];
function _ytInvalidateLiked(){_ytLikedCache.ts=0;}
function _ytFormatLiked(raw){
  const curVid=("www.youtube.com"===location.hostname)?(_ytPl()?.getVideoData?.()?.video_id||_ytUrlVid()||""):("music.youtube.com"===location.hostname?(new URLSearchParams(location.search).get("v")||""):"");
  return raw.map((it,i)=>({idx:i,sel:Boolean(curVid&&it.vid===curVid),dur:it.dur||"",title:it.title||"",artist:it.artist||"",cover:it.cover||""}));
}
async function _scGetLiked(force){
  if(!force&&_ytLikedCache.items.length>0&&Date.now()-_ytLikedCache.ts<3e5){
    const curPath=location.pathname.replace(/\/+$/,"");
    return _ytLikedCache.items.map((it,i)=>({...it,idx:i,sel:Boolean(curPath&&_scLikedPaths[i]===curPath)}));
  }
  const out=[],paths=[],seen=new Set();
  const curPath=location.pathname.replace(/\/+$/,"");
  let nextPath="/me/track_likes?limit=100&linked_partitioning=1";
  for(let page=0;page<4&&nextPath&&out.length<400;page++){
    const data=await _scApi(nextPath);
    if(!data||!Array.isArray(data.collection))break;
    for(const item of data.collection){
      const tr=item?.track;
      if(!tr||!tr.title)continue;
      const p=_scPathFromUrl(tr.permalink_url);
      if(!p||seen.has(p))continue;
      seen.add(p);
      const sec=Math.floor((Number(tr.duration)||0)/1000);
      const dur=sec>0?`${Math.floor(sec/60)}:${String(sec%60).padStart(2,"0")}`:"";
      const cov=_scArt(tr.artwork_url||tr.user?.avatar_url||"");
      paths.push(p);
      out.push({idx:out.length,sel:curPath===p,dur,title:_ytCleanTxt(tr.title),artist:_ytCleanTxt(tr.user?.username||""),cover:cov});
    }
    const nh=data.next_href;
    if(nh&&nh.includes("api-v2.soundcloud.com")){
      try{const u=new URL(nh);u.searchParams.delete("client_id");nextPath=u.pathname+u.search;}catch{nextPath=""}
    }else nextPath="";
  }
  _scLikedPaths=paths;
  _ytLikedCache={ts:Date.now(),items:out,vids:[]};
  return out;
}
async function _ytGetLiked(force=0){
  const f=Boolean(force);
  if("open.spotify.com"===location.hostname){
    if(_ytLikedPromise)return await _ytLikedPromise;
    _ytLikedPromise=_spGetLiked(f).finally(()=>{_ytLikedPromise=null});
    return await _ytLikedPromise;
  }
  if("soundcloud.com"===location.hostname){
    if(_ytLikedPromise)return await _ytLikedPromise;
    _ytLikedPromise=_scGetLiked(f).finally(()=>{_ytLikedPromise=null});
    return await _ytLikedPromise;
  }
  if("www.youtube.com"!==location.hostname&&"music.youtube.com"!==location.hostname)return[];
  if(!f&&_ytLikedCache.items.length>0&&Date.now()-_ytLikedCache.ts<3e5){
    return _ytFormatLiked(_ytLikedCache.items);
  }
  if(_ytLikedPromise)return await _ytLikedPromise;
  _ytLikedPromise=(async()=>{
    const t0=Date.now();
    const isYtm="music.youtube.com"===location.hostname;
    const browseId=isYtm?"VLLM":"VLLL";
    const seenVid=new Set(),all=[],seenTok=new Set();
    let resp=null;
    if(isYtm){
      try{
        const nm=document.querySelector("ytmusic-app")?.networkManager;
        if(nm?.fetch)resp=await nm.fetch("/browse",{browseId});
      }catch{}
    }
    if(!resp)resp=await _ytInnerTube("browse",{browseId},9000);
    let page=resp?_ytExtractPlaylistVideos(resp,seenVid):{rows:[],nextTok:""};
    if(!page.rows.length&&!isYtm){
      const html=await _ytFetchText("https://www.youtube.com/playlist?list=LL",7500);
      if(html){
        const d=_ytExtractJson(html,"var ytInitialData =")||_ytExtractJson(html,'window["ytInitialData"] =');
        if(d)page=_ytExtractPlaylistVideos(d,seenVid);
      }
    }
    all.push(...page.rows);
    if(all.length>0){
      _ytLikedCache={ts:Date.now(),items:all.slice(),vids:all.map(x=>x.vid)};
      try{window.postMessage({type:"wnp-liked-push",items:_ytFormatLiked(all)},window.location.origin)}catch{}
    }
    let tok=page.nextTok;
    for(let p=0;p<24&&tok&&all.length<2500&&(Date.now()-t0)<12500;p++){
      if(seenTok.has(tok))break;
      seenTok.add(tok);
      let r2=null;
      if(isYtm){
        try{
          const nm=document.querySelector("ytmusic-app")?.networkManager;
          if(nm?.fetch)r2=await nm.fetch("/browse",{continuation:tok});
        }catch{}
      }
      if(!r2)r2=await _ytInnerTube("browse",{continuation:tok},6500);
      if(!r2)break;
      const pg=_ytExtractPlaylistVideos(r2,seenVid);
      if(pg.rows.length>0)all.push(...pg.rows);
      if(!pg.nextTok||pg.rows.length===0)break;
      tok=pg.nextTok;
    }
    _ytLikedCache={ts:Date.now(),items:all.slice(),vids:all.map(x=>x.vid)};
    return _ytFormatLiked(all);
  })().finally(()=>{_ytLikedPromise=null});
  return await _ytLikedPromise;
}
async function _ytPlayLiked(idx){
  const i=parseInt(idx,10);
  if(isNaN(i)||i<0)return!1;
  if("open.spotify.com"===location.hostname)return await _spPlayLiked(i);
  if("soundcloud.com"===location.hostname){
    const p=_scLikedPaths[i];
    return p?_scPlayPlaylist("sc:"+p):!1;
  }
  const vid=_ytLikedCache.vids?.[i]||"";
  if(!vid)return!1;
  if("music.youtube.com"===location.hostname){
    location.href=`https://music.youtube.com/watch?v=${encodeURIComponent(vid)}&list=LM`;
    return!0;
  }
  if("www.youtube.com"===location.hostname){
    try{
      const curList=new URLSearchParams(location.search).get("list")||"";
      if(curList==="LL"){
        const links=document.querySelectorAll("ytd-playlist-panel-renderer:not([hidden]) ytd-playlist-panel-video-renderer a[href*='/watch']");
        for(const a of links){
          if(_ytExtractVid(a.href)===vid){a.click();return!0}
        }
      }
    }catch{}
    const url=`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}&list=LL`;
    const ep={watchEndpoint:{videoId:vid,playlistId:"LL"},commandMetadata:{webCommandMetadata:{url:`/watch?v=${encodeURIComponent(vid)}&list=LL`,webPageType:"WEB_PAGE_TYPE_WATCH",rootVe:3832}}};
    return _ytSpaNavigate(ep,url);
  }
  return!1;
}
async function _ytGetPlaylists(force=0){
  const f=Boolean(force);
  if("open.spotify.com"===location.hostname){
    if(_ytPlPromise)return await _ytPlPromise;
    _ytPlPromise=_spGetPlaylists(f).finally(()=>{_ytPlPromise=null});
    return await _ytPlPromise;
  }
  if("soundcloud.com"===location.hostname){
    if(!f&&_ytPlCache.items.length>0&&Date.now()-_ytPlCache.ts<45000)return _ytPlCache.items;
    if(_ytPlPromise)return await _ytPlPromise;
    _ytPlPromise=_scGetPlaylists().then(r=>{if(r.length)_ytPlCache={ts:Date.now(),items:r};return r}).finally(()=>{_ytPlPromise=null});
    return await _ytPlPromise;
  }
  if("music.youtube.com"===location.hostname){
    const curList=new URLSearchParams(location.search).get("list")||"";
    if(!f&&_ytPlCache.items.length>0&&Date.now()-_ytPlCache.ts<30000){
      return _ytPlCache.items.map(p=>({...p,active:curList&&p.id===curList?1:0}));
    }
    const mine=[],yt=[],seen=new Set();
    try{
      const [rLib,rHome]=await Promise.all([
        _ytInnerTube("browse",{browseId:"FEmusic_liked_playlists"},6500),
        _ytInnerTube("browse",{browseId:"FEmusic_home"},6500),
      ]);
      if(rLib)_ytWalkPlaylists(rLib,1,mine,seen,curList,60);
      if(rHome)_ytWalkPlaylists(rHome,2,yt,seen,curList,80);
    }catch{}
    try{
      document.querySelectorAll("ytmusic-guide-entry-renderer a[href*='list='], a[href*='playlist?list=']").forEach(a=>{
        const pid=_ytExtractList(a.href);
        const t=_ytCleanTxt(a.textContent||a.getAttribute("title"));
        if(pid&&t&&!seen.has(pid)){seen.add(pid);mine.push({id:pid,cat:1,active:curList===pid?1:0,title:t,sub:"My Playlist",cover:""})}
      });
      if(!seen.has("LM")){seen.add("LM");mine.unshift({id:"LM",cat:1,active:curList==="LM"?1:0,title:"Liked Songs",sub:"YouTube Music",cover:""})}
    }catch{}
    const out=[...mine.slice(0,60),...yt.slice(0,80)];
    if(out.length)_ytPlCache={ts:Date.now(),items:out};
    return out;
  }
  if("www.youtube.com"!==location.hostname)return[];
  const curList=new URLSearchParams(location.search).get("list")||"";
  if(!f&&_ytPlCache.items.length>0&&Date.now()-_ytPlCache.ts<25000){
    return _ytPlCache.items.map(p=>({...p,active:curList&&p.id===curList?1:0}));
  }
  if(_ytPlPromise)return await _ytPlPromise;
  _ytPlPromise=(async()=>{
    const mine=[],yt=[],seen=new Set();
    const [rAgg,rGuide,rHome]=await Promise.all([
      _ytInnerTube("browse",{browseId:"FEplaylist_aggregation"},7000),
      _ytInnerTube("guide",{},6000),
      _ytInnerTube("browse",{browseId:"FEwhat_to_watch"},7000),
    ]);
    if(rAgg){
      _ytWalkPlaylists(rAgg,1,mine,seen,curList,65);
      const conts=[];
      _ytFindContinuations(rAgg,conts);
      let tok=conts[0]||"";
      for(let p=0;p<2&&tok&&mine.length<65;p++){
        const rc=await _ytInnerTube("browse",{continuation:tok},5500);
        if(!rc)break;
        const before=mine.length;
        _ytWalkPlaylists(rc,1,mine,seen,curList,65);
        const c2=[];_ytFindContinuations(rc,c2);
        tok=c2[0]&&c2[0]!==tok&&mine.length>before?c2[0]:"";
      }
    }
    if(rGuide)_ytWalkPlaylists(rGuide,1,mine,seen,curList,65);
    if(mine.filter(p=>p.id!=="WL"&&p.id!=="LL").length<2){
      const rLib=await _ytInnerTube("browse",{browseId:"FElibrary"},6000);
      if(rLib)_ytWalkPlaylists(rLib,1,mine,seen,curList,65);
    }
    if(!rAgg&&mine.length===0){
      const html=await _ytFetchText("https://www.youtube.com/feed/playlists",6500);
      if(html){
        const d=_ytExtractJson(html,"var ytInitialData =")||_ytExtractJson(html,'window["ytInitialData"] =');
        if(d)_ytWalkPlaylists(d,1,mine,seen,curList,65);
      }
    }
    try{
      document.querySelectorAll("ytd-guide-entry-renderer a[href*='list=']").forEach(a=>{
        const pid=_ytExtractList(a.href);
        const t=_ytCleanTxt(a.textContent||a.getAttribute("title"));
        if(pid&&t&&!seen.has(pid)){seen.add(pid);mine.push({id:pid,cat:1,active:curList===pid?1:0,title:t,sub:"My Playlist",cover:""})}
      });
    }catch{}
    const likedCount=_ytLikedCache.items.length;
    const likedCov=_ytLikedCache.items[0]?.cover||"";
    if(!seen.has("LL")){
      seen.add("LL");
      mine.unshift({id:"LL",cat:1,active:curList==="LL"?1:0,title:"Liked Videos",sub:likedCount>0?`Liked • ${likedCount}`:"My Playlist",cover:likedCov});
    }else if(likedCount>0){
      const ll=mine.find(p=>p.id==="LL");
      if(ll){if(!ll.cover&&likedCov)ll.cover=likedCov;if(!ll.sub||ll.sub==="My Playlist")ll.sub=`Liked • ${likedCount}`}
    }
    if(!seen.has("WL")){
      seen.add("WL");
      mine.splice(1,0,{id:"WL",cat:1,active:curList==="WL"?1:0,title:"Watch Later",sub:"My Playlist",cover:""});
    }
    try{
      document.querySelectorAll("#related a[href*='list='], ytd-watch-next-secondary-results-renderer a[href*='list=']").forEach(a=>{
        const pid=_ytExtractList(a.href);
        if(!pid||seen.has(pid))return;
        const card=a.closest("yt-lockup-view-model, ytd-compact-radio-renderer, ytd-compact-playlist-renderer, ytd-compact-video-renderer")||a.parentElement;
        const t=_ytCardTitle(card||a,a);
        if(!t)return;
        const vid=_ytExtractVid(a.href);
        if(vid&&vid.length===11&&!_ytPlFirstVid.has(pid))_ytPlFirstVid.set(pid,vid);
        const rawImg=card?.querySelector?.("img")?.src||"";
        const cov=rawImg.startsWith("http")?rawImg:(vid?`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`:"");
        seen.add(pid);
        yt.push({id:pid,cat:2,active:curList===pid?1:0,title:t,sub:pid.startsWith("RD")?"Mix • YouTube":"Playlist • YouTube",cover:cov});
      });
    }catch{}
    try{
      const appData=document.querySelector("ytd-app")?.data?.response?.contents?.twoColumnWatchNextResults?.secondaryResults;
      if(appData)_ytWalkPlaylists(appData,2,yt,seen,curList,80);
    }catch{}
    if(rHome)_ytWalkPlaylists(rHome,2,yt,seen,curList,80);
    if(yt.length===0){
      const rMus=await _ytInnerTube("browse",{browseId:"UC-9-kyTW8ZkZNDHQJ6FgpwQ"},5500);
      if(rMus)_ytWalkPlaylists(rMus,2,yt,seen,curList,40);
    }
    const out=[...mine.slice(0,65),...yt.slice(0,80)];
    if(out.length)_ytPlCache={ts:Date.now(),items:out};
    return out;
  })().finally(()=>{_ytPlPromise=null});
  return await _ytPlPromise;
}
async function _ytPlayPlaylist(pid){
  if(!pid)return!1;
  if("open.spotify.com"===location.hostname)return await _spPlayPlaylist(pid);
  if("soundcloud.com"===location.hostname)return _scPlayPlaylist(pid);
  try{
    if("music.youtube.com"===location.hostname){
      location.href="https://music.youtube.com/playlist?list="+encodeURIComponent(pid);
      return!0;
    }
    const vid=pid==="LL"?(_ytLikedCache.vids?.[0]||""):(pid==="WL"?"":(_ytPlFirstVid.get(pid)||""));
    if(vid){
      const url=`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}&list=${encodeURIComponent(pid)}`;
      const ep={watchEndpoint:{videoId:vid,playlistId:pid},commandMetadata:{webCommandMetadata:{url:`/watch?v=${encodeURIComponent(vid)}&list=${encodeURIComponent(pid)}`,webPageType:"WEB_PAGE_TYPE_WATCH",rootVe:3832}}};
      return _ytSpaNavigate(ep,url);
    }
    const url=`https://www.youtube.com/playlist?list=${encodeURIComponent(pid)}&playnext=1&index=1`;
    const ep={watchPlaylistEndpoint:{playlistId:pid},commandMetadata:{webCommandMetadata:{url:`/playlist?list=${encodeURIComponent(pid)}&playnext=1&index=1`,webPageType:"WEB_PAGE_TYPE_WATCH",rootVe:3832}}};
    return _ytSpaNavigate(ep,url);
  }catch{return!1}
}
let _wnpRecs=[];function _wnpFmtViewers(n){n=Number(n);if(!isFinite(n)||n<=0)return"";const f=x=>x.toFixed(1).replace(/\.0$/,"");if(n>=1e6)return f(n/1e6)+"M";if(n>=1e4)return Math.round(n/1e3)+"K";if(n>=1e3)return f(n/1e3)+"K";return String(n)}function _wnpRecsOut(){return _wnpRecs.map((r=>({idx:r.idx,sel:!1,dur:r.dur,title:r.title,artist:r.artist,cover:r.cover})))}function _twGetRecs(){const out=[],seen=new Set,cur=(location.pathname.split("/")[1]||"").toLowerCase();document.querySelectorAll(".side-nav-section a[href]").forEach((a=>{const href=a.getAttribute("href")||"";if(!/^\/[A-Za-z0-9_]+$/.test(href))return;const login=href.slice(1).toLowerCase();if(login===cur||seen.has(login))return;if(a.querySelector('[class*="avatar--offline"]'))return;const st=a.querySelector('[data-a-target="side-nav-live-status"]'),hid=(a.querySelector("p")?.textContent||"").trim();if(!st&&/offline/i.test(hid))return;const img=a.querySelector("img"),name=(a.querySelector('[data-a-target="side-nav-title"]')?.textContent||img?.alt||login).trim();let game="";const meta=a.querySelector('[data-a-target="side-nav-card-metadata"]');if(meta){const ps=[...meta.querySelectorAll("p")].map((p=>p.textContent.trim())).filter(Boolean);game=ps.find((t=>t!==name))||""}else{const m=hid.match(/^[^,]+,\s*(.+)$/);game=m?m[1].trim():""}let v="";if(st){const sp=[...st.querySelectorAll("span")].map((s=>s.textContent.trim())).find((t=>/\d/.test(t)))||"";const n=parseInt(sp.replace(/[^\d]/g,""),10);v=_wnpFmtViewers(n)}seen.add(login);out.push({idx:out.length,dur:v,title:name,artist:game||"Live",cover:(img?.src||"").replace(/-\d+x\d+\.(png|jpe?g|webp)/i,"-150x150.$1"),href,url:"https://www.twitch.tv"+href})}));_wnpRecs=out;return _wnpRecsOut()}function _kickGetRecs(){const out=[],seen=new Set,cur=(location.pathname.split("/")[1]||"").toLowerCase();document.querySelectorAll('a[data-testid^="sidebar-following-"], a[data-testid^="sidebar-recommended-channel-"]').forEach((a=>{const href=a.getAttribute("href")||"";if(!/^\/[A-Za-z0-9_-]+$/.test(href))return;const slug=href.slice(1).toLowerCase();if(slug===cur||seen.has(slug))return;const spans=[...a.querySelectorAll("span")].map((s=>s.textContent.trim())).filter(Boolean);if(spans.some((t=>/^offline$/i.test(t))))return;const img=a.querySelector("img"),name=(img?.alt||spans[0]||slug).trim(),game=spans.find((t=>t!==name&&!/^\d/.test(t)&&!/^(na żywo|live)$/i.test(t)))||"",vt=a.querySelector("span[title]")?.getAttribute("title")||"";seen.add(slug);out.push({idx:out.length,dur:/^\d+$/.test(vt)?_wnpFmtViewers(+vt):"",title:name,artist:game||"Live",cover:img?.src||"",href,url:"https://kick.com"+href})}));_wnpRecs=out;return _wnpRecsOut()}function _wnpPlayRec(i,sel){const r=_wnpRecs[i];if(!r)return!1;const a=[...document.querySelectorAll(sel)].find((x=>x.getAttribute("href")===r.href));if(a){a.click();return!0}location.href=r.url;return!0}function _twPlayRec(i){return _wnpPlayRec(i,".side-nav-section a[href]")}function _kickPlayRec(i){return _wnpPlayRec(i,'a[data-testid^="sidebar-"]')}async function _ytmGetQueue(){if("open.spotify.com"===location.hostname)return await _spGetQueue();if("www.twitch.tv"===location.hostname)return _twGetRecs();if("kick.com"===location.hostname)return _kickGetRecs();if("soundcloud.com"===location.hostname)return _scGetQueue();if("www.youtube.com"===location.hostname)return _ytGetQueue();const e=[];try{const t=document.querySelector("#queue")||document.querySelector("ytmusic-player-queue"),o=document.querySelector("ytmusic-player-bar"),n=t?.queue||o?.queue,r=n?.store?.store,a=r?.getState?.()?.queue,i=n?.getItems?.()||a?.items||[],s="number"==typeof a?.selectedItemIndex?a.selectedItemIndex:-1;if(Array.isArray(i)&&i.length>0){for(let o=0;o<i.length&&e.length<5000;o++){const t=i[o],n=t?.playlistPanelVideoRenderer||t?.playlistPanelVideoWrapperRenderer?.primaryRenderer?.playlistPanelVideoRenderer;if(!n)continue;const r=_ytmQText(n.title).trim();if(!r)continue;const a=(_ytmQText(n.shortBylineText)||_ytmQText(n.longBylineText)).split("•")[0].trim(),l=_ytmQText(n.lengthText).trim(),u=Boolean(n.selected)||o===s,c=_ytmQThumb(n);e.push({idx:o,sel:u,dur:l,title:r,artist:a,cover:c})}}if(0===e.length){const t=document.querySelectorAll("ytmusic-player-queue ytmusic-player-queue-item");for(let o=0;o<t.length&&e.length<5000;o++){const n=t[o],r=(n.querySelector(".song-title")||n.querySelector(".title"))?.textContent?.trim()||"";if(!r)continue;const a=(n.querySelector(".byline")?.textContent||"").split("•")[0].trim(),i=(n.querySelector(".duration")?.textContent||"").trim(),s=n.hasAttribute("selected")||"playing"===n.getAttribute("play-button-state")||"paused"===n.getAttribute("play-button-state"),l=n.querySelector("img#img, img.image, img")?.src||"";e.push({idx:o,sel:s,dur:i,title:r,artist:a,cover:l.startsWith("http")?l:""})}}}catch{}return e}async function _ytmPlayQueue(e){if("open.spotify.com"===location.hostname)return await _spPlayQueue(e);if("www.twitch.tv"===location.hostname)return _twPlayRec(e);if("kick.com"===location.hostname)return _kickPlayRec(e);if("soundcloud.com"===location.hostname)return _scPlayQueue(e);if("www.youtube.com"===location.hostname)return _ytPlayQueue(e);try{const t=document.querySelector("#queue")||document.querySelector("ytmusic-player-queue"),o=document.querySelector("ytmusic-player-bar"),n=(t?.queue||o?.queue)?.store?.store;if("function"==typeof t?.dispatch)return t.dispatch({type:"SET_INDEX",payload:e}),!0;if("function"==typeof n?.dispatch)return n.dispatch({type:"SET_INDEX",payload:e}),!0;const r=document.querySelectorAll("ytmusic-player-queue ytmusic-player-queue-item")[e];if(r)return(r.querySelector("ytmusic-play-button-renderer, #play-button, button")||r).click(),!0}catch{}return!1}let _wnpPipArmedUntil=0;function _wnpNotifyPipState(a){try{window.postMessage({type:"wnp-pip-state",active:!!a},window.location.origin)}catch{}}function _wnpFindBestVideo(){const vs=Array.from(document.querySelectorAll("video")).filter(v=>v&&v.readyState>=1&&v.videoWidth>0&&v.videoHeight>0);if(!vs.length)return null;const nonPrev=vs.filter(v=>!v.closest("ytd-video-preview"));const pool=nonPrev.length?nonPrev:vs;let best=null,bestScore=-1;const ih=window.innerHeight||1080,iw=window.innerWidth||1920;for(const v of pool){let sc=0;if(!v.paused&&!v.ended)sc+=1e9;if(v.closest("#movie_player, #c4-player, ytd-player, .watch-video, .video-player, ytd-reel-video-renderer[is-active]"))sc+=1e7;if(!v.muted&&v.volume>0)sc+=1e6;try{const r=v.getBoundingClientRect();const visW=Math.max(0,Math.min(r.right,iw)-Math.max(r.left,0));const visH=Math.max(0,Math.min(r.bottom,ih)-Math.max(r.top,0));if(visW>=40&&visH>=40)sc+=5e5+visW*visH;else sc+=r.width*r.height*0.1}catch{}if(sc>bestScore){bestScore=sc;best=v}}return best}async function _wnpTogglePip(){if(document.pictureInPictureElement){try{await document.exitPictureInPicture();_wnpNotifyPipState(!1);return{ok:!0,active:!1}}catch{return{ok:!1,active:!0}}}const v=_wnpFindBestVideo();if(!v)return{ok:!1,active:!1,reason:"no-video"};try{v.disablePictureInPicture=!1;v.removeAttribute("disablepictureinpicture")}catch{}if("function"!==typeof v.requestPictureInPicture||!document.pictureInPictureEnabled)return{ok:!1,active:!1,reason:"unsupported"};try{await v.requestPictureInPicture();_wnpNotifyPipState(!0);return{ok:!0,active:!0}}catch(err){const nm=String(err?.name||""),msg=String(err?.message||"");if("NotAllowedError"===nm||/gesture|activation/i.test(msg)){_wnpPipArmedUntil=Date.now()+3500;try{window.focus()}catch{}return{ok:!1,active:!1,needGesture:!0}}return{ok:!1,active:!!document.pictureInPictureElement,reason:nm||"err"}}}document.addEventListener("enterpictureinpicture",()=>_wnpNotifyPipState(!0),!0);document.addEventListener("leavepictureinpicture",()=>_wnpNotifyPipState(!1),!0);window.addEventListener("keydown",(e=>{if(!(e.key==="F20"||e.code==="F20"||e.keyCode===131))return;if(Date.now()>_wnpPipArmedUntil)return;_wnpPipArmedUntil=0;e.preventDefault();e.stopImmediatePropagation();try{window.postMessage({type:"wnp-pip-ack"},window.location.origin)}catch{}if(document.pictureInPictureElement){document.exitPictureInPicture().then(()=>_wnpNotifyPipState(!1)).catch(()=>{});return}const v=_wnpFindBestVideo();if(!v)return;try{v.disablePictureInPicture=!1;v.removeAttribute("disablepictureinpicture")}catch{}if("function"===typeof v.requestPictureInPicture){v.requestPictureInPicture().then(()=>_wnpNotifyPipState(!0)).catch(()=>{})}}),!0);// Rows of the last searches, also kept for the page load that playing one of them can cause
const _wnpSearchStore=new Map((()=>{try{return JSON.parse(sessionStorage.getItem("wnp-search"))||[]}catch{return[]}})());
function _wnpStoreSearch(seq,entries){
  _wnpSearchStore.delete(seq);
  _wnpSearchStore.set(seq,entries);
  while(_wnpSearchStore.size>4)_wnpSearchStore.delete(_wnpSearchStore.keys().next().value);
  try{sessionStorage.setItem("wnp-search",JSON.stringify([..._wnpSearchStore]))}catch{}
}
async function _ytSearchVideos(query){
  const resp=await _ytInnerTube("search",{query},9000);
  if(!resp)return{err:!0,items:[],label:"YouTube"};
  const items=[],entries=[],seen=new Set();
  const walk=n=>{
    if(!n||typeof n!=="object"||items.length>=35)return;
    if(Array.isArray(n)){for(const x of n)walk(x);return;}
    const vr=n.videoRenderer;
    if(vr){
      const vid=String(vr.videoId||"").trim();
      const title=_ytCleanTxt(_ytRunTxt(vr.title));
      if(vid&&title&&!seen.has(vid)){
        seen.add(vid);
        const artist=_ytCleanTxt(_ytRunTxt(vr.ownerText)||_ytRunTxt(vr.longBylineText)||_ytRunTxt(vr.shortBylineText)).split("•")[0].trim();
        let dur=_ytCleanTxt(_ytRunTxt(vr.lengthText));
        if(!_ytIsDur(dur)){
          const liveBadge=Array.isArray(vr.badges)&&vr.badges.some(b=>/LIVE|NA ŻYWO/i.test(String(b?.metadataBadgeRenderer?.style||"")+" "+String(b?.metadataBadgeRenderer?.label||"")));
          dur=liveBadge?"LIVE":"";
        }
        const cover=_ytPickSrc(vr.thumbnail?.thumbnails)||`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
        const idx=entries.length;
        entries.push({kind:"yt",vid});
        items.push({idx,sel:!1,dur,title,artist,cover});
      }
      return;
    }
    const lv=n.lockupViewModel;
    if(lv&&String(lv.contentType||"")==="LOCKUP_CONTENT_TYPE_VIDEO"){
      const ep=lv.rendererContext?.commandContext?.onTap?.innertubeCommand;
      const vid=String(ep?.watchEndpoint?.videoId||lv.contentId||"").trim();
      const md=lv.metadata?.lockupMetadataViewModel;
      const title=_ytCleanTxt(_ytRunTxt(md?.title));
      if(vid&&vid.length===11&&title&&!seen.has(vid)){
        seen.add(vid);
        const artist=_ytCleanTxt(_ytRunTxt(md?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text)).split("•")[0].trim();
        const bTxt=_ytLockupBadgeTxt(lv);
        const dur=_ytIsDur(bTxt)?bTxt:(/LIVE|NA ŻYWO/i.test(bTxt)?"LIVE":"");
        const cover=_ytPickSrc(lv.contentImage?.thumbnailViewModel?.image?.sources)||`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
        const idx=entries.length;
        entries.push({kind:"yt",vid});
        items.push({idx,sel:!1,dur,title,artist,cover});
      }
      return;
    }
    for(const k of Object.keys(n))walk(n[k]);
  };
  walk(resp.contents||resp);
  return{err:!1,items,entries,label:"YouTube"};
}
async function _ytmTabSearch(query){
  let resp=null;
  const params="EgWKAQIIAWoMEA4QChADEAQQCRAF";
  try{
    const nm=document.querySelector("ytmusic-app")?.networkManager;
    if(nm?.fetch)resp=await nm.fetch("/search",{query,params});
  }catch{}
  if(!resp)resp=await _ytInnerTube("search",{query,params},9000);
  if(!resp)return{err:!0,items:[],label:"YouTube Music"};
  const seen=new Set();
  const pg=_ytExtractPlaylistVideos(resp,seen);
  const items=[],entries=[];
  for(const r of pg.rows.slice(0,35)){
    const idx=entries.length;
    entries.push({kind:"ytm",vid:r.vid});
    items.push({idx,sel:!1,dur:r.dur||"",title:r.title,artist:r.artist||"",cover:r.cover||""});
  }
  return{err:!1,items,entries,label:"YouTube Music"};
}
async function _spSearchTracks(query){
  const res=await _spApi(`/search?type=track&limit=30&q=${encodeURIComponent(query)}`,"GET",null,7500);
  if(!res)return{err:!0,items:[],label:"Spotify"};
  const list=Array.isArray(res?.tracks?.items)?res.tracks.items:[];
  const items=[],entries=[],seen=new Set();
  for(const raw of list){
    const t=_spNormTrack(raw);
    if(!t||!t.title||!t.uri||seen.has(t.uri))continue;
    seen.add(t.uri);
    const idx=entries.length;
    entries.push({kind:"sp",uri:t.uri});
    items.push({idx,sel:!1,dur:t.dur||"",title:t.title,artist:t.artist||"",cover:t.cover||""});
  }
  return{err:!1,items,entries,label:"Spotify"};
}
async function _scSearchTracks(query){
  const data=await _scApi(`/search/tracks?limit=30&q=${encodeURIComponent(query)}`);
  if(!data)return{err:!0,items:[],label:"SoundCloud"};
  const items=[],entries=[],seen=new Set();
  for(const tr of(Array.isArray(data.collection)?data.collection:[])){
    if(!tr||!tr.title)continue;
    const p=_scPathFromUrl(tr.permalink_url);
    if(!p||seen.has(p))continue;
    seen.add(p);
    const sec=Math.floor((Number(tr.duration)||0)/1000);
    const dur=sec>0?`${Math.floor(sec/60)}:${String(sec%60).padStart(2,"0")}`:"";
    const cover=_scArt(tr.artwork_url||tr.user?.avatar_url||"");
    const idx=entries.length;
    entries.push({kind:"sc",path:p});
    items.push({idx,sel:!1,dur,title:_ytCleanTxt(tr.title),artist:_ytCleanTxt(tr.user?.username||""),cover});
  }
  return{err:!1,items,entries,label:"SoundCloud"};
}
async function _twSearchChannels(query){
  const f="login displayName profileImageURL(width:150) stream{viewersCount title game{name}}";
  const gql=`query($q:String!){searchUsers(userQuery:$q,first:20){edges{node{${f}}}} searchStreams(userQuery:$q,first:10){edges{node{broadcaster{${f}}}}}}`;
  const wanted=query.toLowerCase().replace(/\s+/g,"");
  const ac=new AbortController();
  const tm=setTimeout(()=>{try{ac.abort()}catch{}},8000);
  try{
    const res=await fetch("https://gql.twitch.tv/gql",{
      method:"POST",
      headers:{"Client-Id":"kimne78kx3ncx6brgo4mv6wki5h1ko","Content-Type":"application/json"},
      body:JSON.stringify({query:gql,variables:{q:query}}),
      signal:ac.signal
    });
    if(!res.ok)return{err:!0,items:[],label:"Twitch"};
    const j=await res.json();
    const d=j?.data;
    if(!d?.searchUsers&&!d?.searchStreams)return{err:!0,items:[],label:"Twitch"};
    const found=[...(d.searchUsers?.edges||[]).map(e=>e?.node),...(d.searchStreams?.edges||[]).map(e=>e?.node?.broadcaster)];
    const rows=[];
    const seen=new Set();
    for(const it of found){
      const login=String(it?.login||"").trim().toLowerCase();
      if(!login||seen.has(login))continue;
      seen.add(login);
      const st=it.stream||null;
      const viewers=Number(st?.viewersCount||0);
      const live=Boolean(st);
      const title=_ytCleanTxt(it.displayName||login);
      const artist=live?_ytCleanTxt(st?.game?.name||st?.title||"Live"):"Offline";
      const dur=live?(_wnpFmtViewers(viewers)||"LIVE"):"";
      const cover=String(it.profileImageURL||"").startsWith("http")?it.profileImageURL:"";
      const exact=login===wanted||title.toLowerCase().replace(/\s+/g,"")===wanted;
      rows.push({exact,live,viewers,login,title,artist,dur,cover});
    }
    rows.sort((a,b)=>(b.exact-a.exact)||(b.live-a.live)||(b.viewers-a.viewers));
    const items=[],entries=[];
    for(const r of rows.slice(0,25)){
      const idx=entries.length;
      entries.push({kind:"tw",login:r.login});
      items.push({idx,sel:!1,dur:r.dur,title:r.title,artist:r.artist,cover:r.cover});
    }
    return{err:!1,items,entries,label:"Twitch"};
  }catch{return{err:!0,items:[],label:"Twitch"}}
  finally{clearTimeout(tm)}
}
async function _kickSearchChannels(query){
  const ac=new AbortController();
  const tm=setTimeout(()=>{try{ac.abort()}catch{}},8000);
  try{
    const res=await fetch(`https://kick.com/api/search?searched_word=${encodeURIComponent(query)}`,{
      credentials:"include",
      headers:{Accept:"application/json"},
      signal:ac.signal
    });
    let raw=[];
    if(res.ok){
      const j=await res.json();
      raw=Array.isArray(j?.channels)?j.channels:(Array.isArray(j)?j:[]);
    }
    if(raw.length===0&&/^[A-Za-z0-9_-]{2,32}$/.test(query.trim())){
      try{
        const r2=await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(query.trim().toLowerCase())}`,{credentials:"include",headers:{Accept:"application/json"},signal:ac.signal});
        if(r2.ok){
          const ch=await r2.json();
          if(ch?.slug)raw=[ch];
        }
      }catch{}
    }
    if(!res.ok&&raw.length===0)return{err:!0,items:[],label:"Kick"};
    const rows=[],seen=new Set();
    for(const ch of raw){
      const slug=String(ch?.slug||ch?.channel_slug||ch?.user?.username||"").trim().toLowerCase();
      if(!slug||seen.has(slug))continue;
      seen.add(slug);
      const ls=ch?.livestream||null;
      const live=Boolean(ch?.is_live||ch?.isLive||ls?.is_live);
      const viewers=Number(ch?.viewer_count??ls?.viewer_count??0);
      const title=_ytCleanTxt(ch?.username||ch?.user?.username||slug);
      const cat=_ytCleanTxt(ch?.category?.name||ls?.categories?.[0]?.name||ls?.session_title||"");
      const artist=live?(cat||"Live"):"Offline";
      const dur=live?(_wnpFmtViewers(viewers)||"LIVE"):"";
      const pic=String(ch?.profile_pic||ch?.profilePic||ch?.user?.profile_pic||"");
      const cover=pic.startsWith("http")?pic:"";
      rows.push({live,viewers,slug,title,artist,dur,cover});
    }
    rows.sort((a,b)=>(b.live-a.live)||(b.viewers-a.viewers));
    const items=[],entries=[];
    for(const r of rows.slice(0,25)){
      const idx=entries.length;
      entries.push({kind:"kick",slug:r.slug});
      items.push({idx,sel:!1,dur:r.dur,title:r.title,artist:r.artist,cover:r.cover});
    }
    return{err:!1,items,entries,label:"Kick"};
  }catch{return{err:!0,items:[],label:"Kick"}}
  finally{clearTimeout(tm)}
}
async function _wnpSiteSearch(arg){
  const seq=Number(arg?.seq||0),query=String(arg?.query||"").trim();
  if(!query)return{err:!1,items:[],label:""};
  let out={err:!0,items:[],entries:[],label:""};
  const h=location.hostname;
  if("www.youtube.com"===h)out=await _ytSearchVideos(query);
  else if("music.youtube.com"===h)out=await _ytmTabSearch(query);
  else if("open.spotify.com"===h)out=await _spSearchTracks(query);
  else if("soundcloud.com"===h)out=await _scSearchTracks(query);
  else if("www.twitch.tv"===h)out=await _twSearchChannels(query);
  else if("kick.com"===h)out=await _kickSearchChannels(query);
  if(!out.err&&Array.isArray(out.entries))_wnpStoreSearch(seq,out.entries);
  return{err:Boolean(out.err),items:Array.isArray(out.items)?out.items:[],label:out.label||""};
}
async function _wnpSiteSearchPlay(arg){
  const seq=Number(arg?.seq||0),idx=parseInt(arg?.idx,10);
  const list=_wnpSearchStore.get(seq);
  const entry=Array.isArray(list)?list[idx]:null;
  if(!entry)return!1;
  if("yt"===entry.kind&&entry.vid){
    const url=`https://www.youtube.com/watch?v=${encodeURIComponent(entry.vid)}`;
    const ep={watchEndpoint:{videoId:entry.vid},commandMetadata:{webCommandMetadata:{url:`/watch?v=${encodeURIComponent(entry.vid)}`,webPageType:"WEB_PAGE_TYPE_WATCH",rootVe:3832}}};
    return _ytSpaNavigate(ep,url);
  }
  if("ytm"===entry.kind&&entry.vid){
    location.href=`https://music.youtube.com/watch?v=${encodeURIComponent(entry.vid)}`;
    return!0;
  }
  if("sp"===entry.kind&&entry.uri){
    const api=Se()?.PlayerAPI;
    if(api&&typeof api.play==="function"){
      try{await api.play({uri:entry.uri},{},{});return!0}catch{}
    }
    const r=await _spApi("/me/player/play","PUT",{uris:[entry.uri]},5500);
    if(r)return!0;
    const m=entry.uri.match(/^spotify:(track|episode):([A-Za-z0-9]+)$/);
    if(m)return _spNavAndPlay(`/${m[1]}/${m[2]}`);
    return!1;
  }
  if("sc"===entry.kind&&entry.path){
    return _scPlayPlaylist("sc:"+entry.path);
  }
  if("tw"===entry.kind&&entry.login){
    const href="/"+entry.login;
    const a=[...document.querySelectorAll(".side-nav-section a[href]")].find(x=>(x.getAttribute("href")||"").toLowerCase()===href);
    if(a){a.click();return!0}
    location.href="https://www.twitch.tv"+href;
    return!0;
  }
  if("kick"===entry.kind&&entry.slug){
    const href="/"+entry.slug;
    const a=[...document.querySelectorAll('a[data-testid^="sidebar-"]')].find(x=>(x.getAttribute("href")||"").toLowerCase()===href);
    if(a){a.click();return!0}
    location.href="https://kick.com"+href;
    return!0;
  }
  return!1;
}
window.addEventListener("message",(async e=>{if(!_wnpFromUs(e)||"wnp-queue-req"!==e.data?.type)return;const{messageId:t,action:o,idx:n}=e.data;let r=[];try{if("play"===o)r=await _ytmPlayQueue(n);else if("getPlaylists"===o)r=await _ytGetPlaylists(n);else if("playPlaylist"===o)r=await _ytPlayPlaylist(n);else if("getLiked"===o)r=await _ytGetLiked(n);else if("playLiked"===o)r=await _ytPlayLiked(n);else if("invalidateLiked"===o){_ytInvalidateLiked();r=!0}else if("search"===o)r=await _wnpSiteSearch(n);else if("searchPlay"===o)r=await _wnpSiteSearchPlay(n);else if("togglePip"===o)r=await _wnpTogglePip();else if("armPip"===o){_wnpPipArmedUntil=Date.now()+3500;try{window.focus()}catch{}r=!!_wnpFindBestVideo()}else if("pipState"===o)r=!!document.pictureInPictureElement;else r=await _ytmGetQueue()}catch{r=[]}window.postMessage({type:"wnp-queue-res",messageId:t,returnValue:r},window.location.origin)}))})();
