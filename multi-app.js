/* Multi-family UI. All data and permissions come from the scoped mf_* RPCs. */
(()=>{'use strict';
 const db=window.noelDB,$=id=>document.getElementById(id),screen=$('screen');
 const emailRecoveryEnabled=window.NOEL_EMAIL_RECOVERY_ENABLED===true;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const avatar=a=>window.NOEL_AVATARS[a]?'<img class="avatar-image" alt="" src="data:image/svg+xml;base64,'+NOEL_AVATARS[a]+'">':'🎅';
 const check=(name,label,checked=false,value='')=>'<label class="check-row"><input type="checkbox" name="'+name+'" value="'+esc(value)+'" '+(checked?'checked':'')+'><span>'+esc(label)+'</span></label>';
 let user=null,boot=null,family=null,context=null,page='home',selected=null,sharedOwner=null,epoch=0,signup=false;
 let actions={},forms={};
 const action=(name,fn)=>{actions[name]=fn;return 'data-action="'+name+'"';};
 const button=(label,name,fn,cls='secondary')=>'<button type="button" class="'+cls+'" '+action(name,fn)+'>'+label+'</button>';
 const supportsMultipleLists=()=>window.NOEL_STATUS?.multiple_lists===true;
 const multipleLists=()=>supportsMultipleLists()&&boot.families.length>=2;
 const mainLists=()=>boot.lists.filter(l=>l.is_primary!==false);
 const listTitle=l=>l.title||'Liste principale';
 const uniqueChildren=lists=>[...new Map(lists.filter(l=>l.child_id).sort((a,b)=>Number(!!a.is_primary)-Number(!!b.is_primary)).map(l=>[l.child_id,l])).values()];
 const relatedLists=l=>boot.lists.filter(x=>x.owner_id===l.owner_id&&x.child_id===l.child_id&&x.id!==l.id);
 const toggleClass=enabled=>'ghost '+(enabled?'action-remove':'action-add');
 const rpc=async(name,args)=>{const {data,error}=await db.rpc(name,args);if(error||data?.error)throw Error(error?.message||data.error);return data;};
 const read=(kind,id=null)=>rpc('mf_read',{p_kind:kind,p_family:family?.id||null,p_id:id});
 const write=(act,id=null,data={})=>rpc('mf_write',{p_action:act,p_family:family?.id||null,p_id:id,p_data:data});
 const status=(message,error=false)=>{$('status').textContent=message;$('status').className=error?'error':'';};
 async function busy(element,fn){if(element)element.disabled=true;try{await fn()}catch(e){status(e.message||'Action impossible.',true);$('status').scrollIntoView({block:'nearest'});}finally{if(element)element.disabled=false;}}
 function confirmAction(title,text){return new Promise(resolve=>{const d=$('confirmDialog');$('confirmTitle').textContent=title;$('confirmText').textContent=text;d.returnValue='cancel';d.addEventListener('close',()=>resolve(d.returnValue==='yes'),{once:true});d.showModal();});}
 function closeMenu(){$('navigationDialog').close();$('menuToggle').setAttribute('aria-expanded','false');document.body.classList.remove('navigation-open');}
 function closeProfile(){const details=$('familySwitch').querySelector('details');if(details)details.open=false;$('profileMenu').classList.add('hidden');$('profileToggle').setAttribute('aria-expanded','false');}
 async function refresh(preferred){boot=await read('bootstrap');const saved=localStorage.getItem('noel-family:'+user.id);family=boot.families.find(f=>f.id===(preferred||family?.id||saved))||boot.families[0]||null;if(family)localStorage.setItem('noel-family:'+user.id,family.id);context=family?await read('family'):null;if(family&&window.NOEL_STATUS?.family_options)family.options=await rpc('mf_family_options',{p_family:family.id,p_options:null});if(family&&window.NOEL_STATUS?.family_year)family.year=await rpc('mf_family_year',{p_family:family.id,p_year:null});chrome();}
 function chrome(){
  document.querySelector('.menu-shell').classList.toggle('hidden',!user);$('headerUser').classList.toggle('hidden',!user);$('familyLinks').classList.remove('hidden');$('familyLinks').querySelector('[data-tab=join]').classList.toggle('hidden',!user);$('familyLinkSeparator').classList.toggle('hidden',!user);
  document.querySelector('.family-ornament-photo').classList.toggle('hidden',!user||family?.ornament!=='photo');
  document.querySelector('.eyebrow').textContent=family?'✦\u00a0'+family.name.toLocaleUpperCase('fr-FR')+' · '+(family.year||new Date().getFullYear())+'\u00a0✦':'✦\u00a0NOËL EN FAMILLE\u00a0✦';
  if(!user){$('activeFamily').textContent='';return;}
  document.querySelector('#mainNav [data-tab=mine] span:last-child').textContent=multipleLists()?'Mes listes':'Ma liste';
  $('who').textContent=boot.account.name;$('myAvatar').innerHTML=avatar(boot.account.avatar);$('activeFamily').textContent=family?.name||'À toi de choisir ta famille';
  for(const key of ['meals','santa'])document.querySelector('#mainNav [data-tab='+key+']').classList.toggle('hidden',!family||family.options?.[key]===false);
  $('adminAccountsTab').classList.toggle('hidden',family?.role!=='admin');
  $('changeAvatar').innerHTML='<span class="profile-account-avatar" aria-hidden="true">'+avatar(boot.account.avatar)+'</span><span>Mon compte</span>';
  $('familySwitch').innerHTML=family?'<div class="active-family-card"><small>Famille active</small><strong>'+esc(family.name)+'</strong></div>'+(boot.families.length>1?'<details class="profile-family-details"><summary>Changer de famille</summary>'+boot.families.map(f=>'<button class="family-choice '+(f.id===family.id?'selected':'')+'" data-family="'+f.id+'" '+(f.id===family.id?'aria-current="true"':'')+'><span class="choice-name"><span class="family-dot family-dot-'+(['forest','berry','midnight'].includes(f.palette)?f.palette:'forest')+'" aria-hidden="true"></span>'+esc(f.name)+'</span><span class="selected-mark" aria-hidden="true">'+(f.id===family.id?'✓':'')+'</span></button>').join('')+'</details>':''):'';
  $('familySwitch').querySelectorAll('[data-family]').forEach(b=>b.onclick=()=>busy(b,async()=>{const id=b.dataset.family;closeProfile();sharedOwner=null;await refresh(id);await go('home');$('profileToggle').focus({preventScroll:true});}));
  document.body.dataset.palette=family?.palette||'forest';
  const hero=document.querySelector('.hero');hero.querySelector('.neutral-ornament')?.remove();
  hero.querySelector('.family-ornament-photo').classList.toggle('hidden',family?.ornament!=='photo');
  if(family&&family.ornament!=='photo'){const ornament=document.createElement('div');ornament.className='neutral-ornament';ornament.dataset.style=family.ornament;ornament.setAttribute('aria-hidden','true');ornament.innerHTML='<span>'+(family.ornament==='snow'?'❄':family.ornament==='ribbon'?'✦':'✧')+'</span>';hero.prepend(ornament);}
 }
 async function go(next,id=null){if(['meals','santa'].includes(next)&&family?.options?.[next]===false)next='home';page=next;selected=id;closeMenu();closeProfile();status('');await render();}
 function heading(title,description=''){return (page!=='home'?button('← Accueil','back',()=>go('home'),'home-back ghost'):'')+'<h1>'+esc(title)+'</h1>'+(description?'<p class="muted">'+esc(description)+'</p>':'');}
 function bind(){
  const offeringsSelect=$('offeringsSelect');if(offeringsSelect)offeringsSelect.onchange=()=>busy(offeringsSelect,async()=>{sharedOwner=offeringsSelect.value||null;await render();$('offeringsSelect')?.focus({preventScroll:true});});
  screen.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>busy(b,()=>actions[b.dataset.action]?.(b)));
  screen.querySelectorAll('form[id]').forEach(f=>f.onsubmit=e=>{e.preventDefault();busy(e.submitter||f.querySelector('[type=submit]')||f.querySelector('button'),()=>forms[f.id]?.(new FormData(f),f,e));});
  screen.querySelectorAll('.description-toggle').forEach(b=>{const p=b.previousElementSibling;b.classList.toggle('hidden',p.scrollHeight<=p.clientHeight+1);b.onclick=()=>{const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',open);p.classList.toggle('expanded',open);b.textContent=open?'Voir moins':'Voir plus';};});
  screen.querySelectorAll('[data-eye]').forEach(b=>b.onclick=()=>{const input=$(b.dataset.eye);const show=input.type==='password';input.type=show?'text':'password';b.setAttribute('aria-label',show?'Masquer le code':'Afficher le code');b.setAttribute('aria-pressed',show);});
 }
 async function render(){
  const ticket=++epoch;actions={};forms={};screen.setAttribute('aria-busy','true');
  document.querySelector('.hero').classList.toggle('hidden',page==='family-onboarding'||!!user&&page!=='home');
  try{
   let html;
   if(page==='recover-confirm')html=recoverConfirm();
   else if(page==='family-onboarding')html=onboardingView();
   else if(!user)html=authView();
   else if(!family&&!['create','join','account','family-onboarding'].includes(page)){page='join';html=joinView();}
   else if(page==='home')html=homeView();
   else if(page==='join')html=joinView();
   else if(page==='create')html=createView();
   else if(page==='account')html=accountView();
   else if(page==='mine'&&multipleLists())html=collectionView();
   else if(page==='mine'){selected=mainLists().find(x=>!x.child_id&&x.owner)?.id;page='list';html=await listView();}
   else if(page==='list')html=await listView();
   else if(page==='child-lists'&&multipleLists())html=collectionView(selected);
   else if(page==='children')html=childrenView();
   else if(page==='offerings')html=await offeringsView();
   else if(page==='family-admin')html=await adminView();
   else if(page==='admin-gifts')html=await adminGiftsView();
   else if(page==='meals')html=await mealsView();
   else if(page==='santa')html=await santaView();
   else html=homeView();
   if(ticket!==epoch)return;screen.innerHTML=html;bind();
  }catch(e){if(ticket===epoch){screen.innerHTML=heading('Chargement impossible')+'<p class="error">'+esc(e.message)+'</p>';bind();}}
  finally{if(ticket===epoch)screen.removeAttribute('aria-busy');}
 }
 const password=(id,label='Code personnel')=>'<label for="'+id+'">'+label+'</label><div class="password-wrap"><input id="'+id+'" name="'+id+'" type="password" minlength="8" maxlength="128" required autocomplete="'+(signup||page==='family-onboarding'&&!sessionStorage.getItem('noel-family-account-created')?'new-password':'current-password')+'"><button type="button" class="eye" data-eye="'+id+'" aria-label="Afficher le code" aria-pressed="false"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>';
 function authView(){
  const creatingFamily=false;
  forms.login=async data=>{
   if(signup&&!/^[a-zA-Z0-9_.-]{3,40}$/.test(String(data.get('login')||'').trim()))throw Error('Identifiant : 3 à 40 lettres sans accent, chiffres, points ou tirets.');
   if(signup&&data.get('secret')!==data.get('repeat'))throw Error('Les deux codes ne correspondent pas.');
   const {data:result,error}=await db.functions.invoke('family-auth',{body:{action:signup?'signup':'login',name:data.get('login'),display_name:data.get('name'),code:data.get('secret')}});
   if(error){let message=result?.message;try{const response=error.context;if(response&&typeof response.json==='function'){const details=await response.json();if(typeof details?.message==='string')message=details.message;}}catch{}throw Error(message||(signup?'Création du compte impossible pour le moment. Réessaie dans quelques instants.':'Connexion impossible. Vérifie ton identifiant et ton code personnel.'));}
   if(!signup&&!result?.session)throw Error(result?.message||'Connexion impossible. Vérifie ton identifiant et ton code personnel.');
   if(signup&&!result?.message)throw Error('Le serveur n’a pas confirmé la création du compte. Réessaie dans quelques instants.');
   if(signup){if(!creatingFamily){sessionStorage.setItem('noel-join-code',String(data.get('family_code')||'').trim());sessionStorage.setItem('noel-join-publish','true');}else sessionStorage.removeItem('noel-join-code');signup=false;try{return await forms.login(data);}catch(e){await render();const loginInput=screen.querySelector('#login input[name=login]');if(loginInput)loginInput.value=String(data.get('login')||'');throw Error('Ton compte est créé, mais la connexion automatique a échoué : '+e.message);}}
   const session=await db.auth.setSession(result.session);if(session.error)throw session.error;user=session.data.user;await refresh();sessionStorage.removeItem('noel-create-family');const pendingCode=sessionStorage.getItem('noel-join-code');if(pendingCode){try{const preview=await write('preview-family',null,{code:pendingCode});await write('join-family',null,{code:pendingCode,publish:sessionStorage.getItem('noel-join-publish')==='true'});sessionStorage.removeItem('noel-join-code');sessionStorage.removeItem('noel-join-publish');await refresh(preview.id);page='home';await render();status('Bienvenue dans '+preview.name+' !');}catch(e){page='join';await render();status('Ton compte est connecté, mais la famille n’a pas pu être rejointe : '+e.message,true);}return;}page='home';await render();
  };
  return '<section class="panel account-form"><div class="auth-actions">'+button('Connexion','loginMode',()=>{signup=false;return render();},signup?'ghost':'secondary')+button('Créer un compte','signupMode',()=>{signup=true;return render();},signup?'secondary':'ghost')+'</div><h1>'+(signup?'Créer mon compte':'Connexion')+'</h1>'+(signup?'<p>Un seul compte pour toutes tes familles.</p>':'')+'<form id="login"><label>Identifiant<input name="login" autocomplete="username" required '+(signup?'minlength="3" maxlength="40"':'maxlength="60"')+' placeholder="'+(signup?'Ex. thomas.dupont':'Ton identifiant')+'"></label>'+(signup?'<label>Prénom affiché<input name="name" required maxlength="60" autocomplete="given-name"></label><p class="subtle">Identifiant unique : 3 à 40 lettres sans accent, chiffres, points ou tirets.</p>':'')+(signup&&!creatingFamily?'<label>Code famille<input name="family_code" required '+(window.NOEL_STATUS?.family_code_digits===4?'minlength="4" maxlength="4" pattern="[0-9]{4}" inputmode="numeric" placeholder="Ex. 1234"':'maxlength="80" placeholder="Le code partagé par ta famille"')+' autocomplete="off"></label>':'')+password('secret','Code personnel (8 caractères minimum)')+(signup?password('repeat','Confirmer le code'):'')+'<button type="submit">'+(signup?'Créer mon compte':'Se connecter')+'</button></form>'+(signup?button('Pas encore de famille ? Créer sa famille','signupFamilyMode',beginFamilyOnboarding,'text-link'):'')+(!signup?'<p>Vous n’avez pas encore de compte ? '+button('Créer votre compte','createAccount',()=>{signup=true;return render();},'text-link')+'</p>'+button('Code personnel oublié ?','forgot',forgotView,'text-link'):'')+'</section>';
 }

 async function beginFamilyOnboarding(){sessionStorage.setItem('noel-create-family','true');sessionStorage.removeItem('noel-join-code');signup=false;await go('family-onboarding');screen.scrollIntoView({block:'start'});}
 async function leaveFamilyOnboarding(){sessionStorage.removeItem('noel-create-family');sessionStorage.removeItem('noel-family-account-created');if(user){await db.auth.signOut();user=null;boot=null;family=null;context=null;chrome();}signup=false;await go('home');}
 function onboardingHeader(step){return button('← Revenir à la connexion / inscription','leaveOnboarding',leaveFamilyOnboarding,'ghost onboarding-back')+'<p class="onboarding-step">Étape '+step+' sur 2 · '+(step===1?'Création du compte':'Création de la famille')+'</p>';}
 async function onboardingAuth(body){const {data,error}=await db.functions.invoke('family-auth',{body});if(error){let message=data?.message;try{message=(await error.context.json()).message||message;}catch{}throw Error(message||'Action impossible pour le moment. Réessaie dans quelques instants.');}return data;}
 function onboardingView(){
  if(user)return createView(true);
  const created=sessionStorage.getItem('noel-family-account-created');
  forms.onboardingAccount=async data=>{
   const login=String(data.get('login')||'').trim(),secret=String(data.get('secret')||'');
   if(!created){if(!/^[a-zA-Z0-9_.-]{3,40}$/.test(login))throw Error('Identifiant : 3 à 40 lettres sans accent, chiffres, points ou tirets.');if(secret!==data.get('repeat'))throw Error('Les deux codes ne correspondent pas.');const result=await onboardingAuth({action:'signup',name:login,display_name:data.get('name'),code:secret});if(!result?.message)throw Error('Le serveur n’a pas confirmé la création du compte.');sessionStorage.setItem('noel-family-account-created',login);}
   try{const result=await onboardingAuth({action:'login',name:login,code:secret});if(!result?.session)throw Error('Connecte-toi pour poursuivre la création de ta famille.');const session=await db.auth.setSession(result.session);if(session.error)throw session.error;user=session.data.user;await refresh();await render();screen.scrollIntoView({block:'start'});}catch(e){await render();throw e;}
  };
  return onboardingHeader(1)+'<section class="panel account-form"><h1>Créer mon compte</h1><p>'+(created?'Ton compte est créé. Connecte-toi pour passer à la création de ta famille.':'Crée ton compte, puis ta famille. Aucun code famille nécessaire.')+'</p><form id="onboardingAccount"><label>Identifiant<input name="login" value="'+esc(created||'')+'" required minlength="3" maxlength="40" autocomplete="username" placeholder="Ex. thomas.dupont"></label>'+(!created?'<label>Prénom affiché<input name="name" required maxlength="60" autocomplete="given-name"></label><p class="subtle">Identifiant : 3 à 40 lettres sans accent, chiffres, points ou tirets.</p>':'')+password('secret','Code personnel (8 caractères minimum)')+(!created?password('repeat','Confirmer le code'):'')+'<button type="submit">'+(created?'Continuer vers ma famille':'Créer mon compte et continuer')+'</button></form></section>';
 }

 async function forgotView(){
  if(!emailRecoveryEnabled){
   screen.innerHTML='<section class="panel account-form"><h1>Code personnel oublié ?</h1><p>Contacte Thomas en lui indiquant ton identifiant. Après vérification de ton identité, il pourra réinitialiser ton code personnel.</p><p>Garde ton compte actuel : pas besoin d’en créer un nouveau.</p>'+button('Retour à la connexion','backLogin',render,'ghost')+'</section>';bind();return;
  }
  forms.forgot=async data=>{const {data:r,error}=await db.functions.invoke('family-account',{body:{action:'forgot',login:data.get('login')}});if(error)throw Error(r?.message||'Récupération indisponible. Contacte le support.');status(r.message);};
  screen.innerHTML='<section class="panel account-form"><h1>Code personnel oublié ?</h1><p>Entre ton identifiant. Si tu as vérifié une adresse e-mail, tu recevras un lien.</p><form id="forgot"><label>Identifiant<input name="login" required maxlength="60" autocomplete="username"></label><button type="submit">Recevoir un lien</button></form><p>Pas d’adresse vérifiée ou identifiant oublié ? Contacte l’équipe qui gère le site pour vérifier ton identité et récupérer ton compte. Ne recrée pas de compte.</p>'+button('Retour à la connexion','backLogin',render,'ghost')+'</section>';bind();
 }
 const recovery=new URLSearchParams(location.hash.slice(1));
 function recoverConfirm(){
  const verify=recovery.get('account')==='verify';
  forms.recovery=async data=>{
   if(!verify&&data.get('newSecret')!==data.get('newRepeat'))throw Error('Les deux codes ne correspondent pas.');
   const {data:r,error}=await db.functions.invoke('family-account',{body:{action:'confirm',purpose:recovery.get('account'),id:recovery.get('id'),token:recovery.get('token'),password:data.get('newSecret')}});
   if(error)throw Error(r?.message||'Lien expiré ou invalide. Demande un nouveau lien.');
   recovery.delete('token');history.replaceState(null,'',location.pathname+location.search);if(!verify){await db.auth.signOut();user=null;}else if(user)await refresh();page=user?'account':'home';await render();status(r.message);
  };
  return '<section class="panel account-form"><h1>'+(verify?'Vérifier mon adresse':'Choisir un nouveau code personnel')+'</h1><form id="recovery">'+(verify?'<p>Confirme cette adresse pour pouvoir récupérer ton compte.</p>':password('newSecret','Nouveau code personnel')+password('newRepeat','Confirmer le code'))+'<button type="submit">'+(verify?'Vérifier mon adresse':'Enregistrer le nouveau code')+'</button></form></section>';
 }
 function homeView(){
  const mine=multipleLists()?boot.lists:mainLists();
  const others=context.lists.filter(l=>!l.manage||(!l.owner&&!mine.some(m=>m.id===l.id)));
  const showTitle=l=>supportsMultipleLists()&&(multipleLists()||!l.manage||!l.owner);
  const cards=lists=>'<div class="people-grid">'+lists.map(l=>'<button type="button" class="person-card" '+action('list-'+l.id,()=>go('list',l.id))+'><span class="avatar">'+avatar(l.avatar)+'</span><span class="person-name">'+esc(l.name)+'</span>'+(showTitle(l)?'<span class="muted">'+esc(listTitle(l))+'</span>':'')+'<span class="person-card-bottom"><span>'+l.count+' idée'+(l.count>1?'s':'')+'</span><span aria-hidden="true">›</span></span></button>').join('')+'</div>';
  const draw=query=>{const q=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const filter=l=>(l.name+(showTitle(l)?' '+listTitle(l):'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q);return '<h2>'+(multipleLists()?'Mes listes':'Les listes que je gère')+'</h2><p class="muted">Ajoute des idées sur les listes que tu gères (toi, kids…)</p>'+cards(mine.filter(filter))+'<h2>Toutes les listes ('+others.filter(filter).length+')</h2><p class="muted">Découvre les listes et réserve des idées.</p>'+cards(others.filter(filter))+(others.length?'':'<p>Aucune autre liste partagée pour le moment.</p>');};
  actions.searchBind=()=>{};
  setTimeout(()=>{const input=$('familySearch');if(input)input.oninput=()=>{$('familyLists').innerHTML=draw(input.value);bind();};},0);
  return heading('Cher Père Noël…')+'<label class="family-search">Trouver une liste<input type="search" id="familySearch" placeholder="Prénom ou nom de liste" autocomplete="off"></label><div id="familyLists">'+draw('')+'</div>';
 }

 function collectionView(childId=null){
  const lists=boot.lists.filter(l=>childId?l.child_id===childId:!l.child_id&&l.owner);
  const child=lists.find(l=>l.is_primary)||lists[0];
  if(childId&&!child)return heading('Listes indisponibles');
  forms.createList=async data=>{
   const result=await write('list-create',childId,{title:data.get('title')});
   await refresh();await go('list',result.id);
  };
  const create=!childId||child.owner?'<details class="panel add-form"><summary>Créer une liste</summary><form id="createList"><label>Nom de la liste<input name="title" required maxlength="60"></label><button type="submit">Créer la liste</button></form></details>':'';
  return heading(childId?'Listes de '+child.name:'Mes listes')+
   (childId?button('← Mes enfants','back-children',()=>go('children'),'ghost'):'')+
   create+'<div class="people-grid">'+lists.map(l=>'<button type="button" class="person-card" '+action('open-'+l.id,()=>go('list',l.id))+'><span class="person-name">'+esc(listTitle(l))+'</span><span>'+l.count+' idée'+(l.count===1?'':'s')+'</span></button>').join('')+'</div>';
 }

 function listSettings(list){
  const back=()=>list.child_id?go('child-lists',list.child_id):go('mine');
  let html=button(list.child_id?'← Listes de '+esc(list.name):'← Mes listes','back-lists',back,'ghost');
  if(!list.owner)return html;
  forms.renameList=async data=>{
   await write('list-rename',list.id,{title:data.get('title')});
   await refresh();await render();status('Liste renommée.');
  };
  forms.duplicateList=async data=>{
   const result=await write('list-duplicate',list.id,{title:data.get('title')});
   await refresh();await go('list',result.id);status('Liste dupliquée.');
  };
  const remove=relatedLists(list).length?button('Supprimer la liste','delete-list',async()=>{
   if(!await confirmAction('Supprimer cette liste ?', 'Ses idées et les réservations associées seront supprimées.'))return;
   await write('list-delete',list.id);await refresh();await back();
  },'ghost action-remove'):'';
  return html+'<details class="panel"><summary>Gérer cette liste</summary>'+
   '<form id="renameList"><label>Nom de la liste<input name="title" required maxlength="60" value="'+esc(listTitle(list))+'"></label><button type="submit">Renommer</button></form>'+
   '<form id="duplicateList"><label>Nom de la copie<input name="title" required maxlength="60" value="'+esc(('Copie de '+listTitle(list)).slice(0,60))+'"></label><button type="submit">Dupliquer les idées</button></form>'+remove+'</details>';
 }

 function giftTransfer(list,gift,destinations){
  if(!destinations.length)return '';
  const id='transfer-'+gift.id;
  forms[id]=async(data,form,event)=>{
   const mode=event.submitter?.value;
   await write('gift-transfer',list.id,{gift_id:gift.id,list_id:data.get('list'),mode});
   await refresh();await render();status(mode==='move'?'Idée déplacée.':'Idée copiée.');
  };
  return '<details class="panel"><summary>Copier ou déplacer</summary><form id="'+id+'"><label>Liste de destination<select name="list" required>'+
   destinations.map(l=>'<option value="'+esc(l.id)+'">'+esc(listTitle(l))+'</option>').join('')+
   '</select></label><div class="form-actions"><button type="submit" value="copy">Copier</button><button type="submit" value="move">Déplacer</button></div></form></details>';
 }

 function reservationStatus(g){
  const panel='reserver-name-'+g.id;
  const reveal=family.role==='admin'&&window.NOEL_STATUS?.reservation_privacy?'<button type="button" class="reveal-reserver" aria-label="Afficher la personne qui a réservé" aria-expanded="false" aria-controls="'+panel+'" '+action('reserver-'+g.id,async b=>{const name=$(panel);if(b.getAttribute('aria-expanded')==='true'){name.hidden=true;b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','Afficher la personne qui a réservé');return;}const data=await rpc('mf_reserver',{p_family:family.id,p_gift:g.id});if(!data.reserved){await render();return;}name.textContent='Réservé par '+data.name;name.hidden=false;b.setAttribute('aria-expanded','true');b.setAttribute('aria-label','Masquer la personne qui a réservé');})+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>':'';
  return '<div class="reservation-status"><p class="tag">Déjà réservé</p>'+reveal+'</div>'+(reveal?'<p class="reserver-name" id="'+panel+'" hidden></p>':'');
 }

 function giftCard(g,controls){return '<article class="gift-card'+(g.purchased?' bought':'')+'"><div class="gift-card-heading"><h2>'+esc(g.title)+'</h2>'+(g.preference?'<p class="gift-preference-badge" role="img" aria-label="Cadeau favori" title="Un de mes favoris">★'+'</p>':'')+'</div>'+(g.description?'<div class="description-block"><p class="gift-description">'+esc(g.description)+'</p><button class="description-toggle ghost" aria-expanded="false">Voir plus</button></div>':'')+(g.second_hand?'<p class="second-hand-tag">Seconde main acceptée</p>':'')+(/^https?:\/\//i.test(g.url)?'<p><a href="'+esc(g.url)+'" target="_blank" rel="noopener noreferrer">Lien boutique</a></p>':'')+'<div class="gift-actions">'+controls+'</div></article>';}
 function preferenceField(g={}){return check('preference','Ce cadeau est un de mes favoris',!!g.preference,'true');}
 function giftFields(g={}){return '<label>Nom du cadeau<input name="title" required maxlength="120" value="'+esc(g.title)+'"></label><label>Description<textarea name="description" maxlength="1000">'+esc(g.description)+'</textarea></label><label>Lien boutique (facultatif)<input type="url" name="url" maxlength="2048" value="'+esc(g.url)+'"></label>'+(window.NOEL_STATUS?.gift_preference?preferenceField(g):'')+(window.NOEL_STATUS?.second_hand?check('second_hand','Seconde main acceptée',g.second_hand===true,'true'):'');}
 async function listView(){
  const list=await read('list',selected);const destinations=multipleLists()&&list.manage?relatedLists(list):[];if(window.NOEL_STATUS?.gift_preference)list.gifts.sort((a,b)=>Number(!!b.preference)-Number(!!a.preference)||a.title.localeCompare(b.title,'fr'));let editing=null;
  forms.gift=async data=>{await write('gift-save',list.id,{gift_id:editing,title:data.get('title'),description:data.get('description'),url:data.get('url'),...(window.NOEL_STATUS?.gift_preference?{preference:data.get('preference')==='true'?1:0}:{}),...(window.NOEL_STATUS?.second_hand?{second_hand:data.get('second_hand')==='true'}:{})});await refresh();await render();};
  forms.visibility=async(data,form)=>{await write('publish',list.id,{families:data.getAll('families')});await refresh();await render();status('Familles mises à jour.');};
  const showTitle=supportsMultipleLists()&&(multipleLists()||!list.owner);
  let html=heading(showTitle?listTitle(list):list.manage?(list.child_id?'Liste de '+list.name:'Ma liste de cadeaux'):'Liste de '+list.name);
  if(showTitle&&(list.child_id||!list.manage||!list.owner))html+='<p class="muted">'+esc(list.name)+'</p>';
  if(multipleLists()){
   if(list.manage)html+=listSettings(list);
   if(list.owner&&list.child_id&&list.families.includes(family.id))html+=childManagers(list);
  }
  if(list.owner&&boot.families.length>1){html+='<details class="panel list-sharing"><summary>Choisir les familles qui voient cette liste</summary><p>La même liste et les mêmes réservations sont communes aux familles sélectionnées.</p><form id="visibility">'+boot.families.map(f=>check('families',f.name,list.families.includes(f.id),f.id)).join('')+'<button type="submit">Enregistrer</button></form></details>';}
  else if(list.owner&&(list.child_id||supportsMultipleLists())){html+='<article class="list-sharing"><h2>Visibilité de la liste</h2><form id="visibility">'+check('families','Afficher cette liste dans '+family.name,list.families.includes(family.id),family.id)+'<button type="submit">Enregistrer</button></form></article>';}

  if(!list.manage)html+='<p class="gift-privacy-note">🎁 Surprise garantie ! Le destinataire ne voit pas les cadeaux réservés.</p>';
  if(list.manage)html+='<details class="panel add-form" id="giftComposer" '+(!list.gifts.length?'open':'')+'><summary>Ajouter une idée</summary><form id="gift">'+giftFields()+'<button type="submit" id="giftSubmit">Ajouter l’idée</button></form></details>';
  html+=list.gifts.map(g=>{
   let controls=list.manage?button('Modifier','edit-'+g.id,()=>{editing=g.id;$('giftComposer').open=true;const f=$('gift');for(const k of ['title','description','url'])f.elements[k].value=g[k];if(f.elements.second_hand)f.elements.second_hand.checked=g.second_hand===true;if(f.elements.preference)f.elements.preference.checked=!!g.preference;$('giftSubmit').textContent='Enregistrer';f.scrollIntoView({block:'center',behavior:'smooth'});})+button('Supprimer','delete-'+g.id,async()=>{if(await confirmAction('Supprimer l’idée ?',g.title)){await write('gift-delete',list.id,{gift_id:g.id});await refresh();await render();}},'ghost'):'';
   if(list.manage&&multipleLists())controls+=giftTransfer(list,g,destinations);
   if(!list.manage||list.child_id&&window.NOEL_STATUS?.child_reservations&&context.lists.some(l=>l.id===list.id))controls+='<div class="gift-reservation-actions">'+(g.reserved?reservationStatus(g)+(g.mine?button('Annuler ma réservation','release-'+g.id,async()=>{if(await confirmAction('Annuler la réservation ?',g.title)){await write('release',g.id);await render();}},'ghost action-remove'):''):button('Je prends ce cadeau','reserve-'+g.id,async()=>{await write('reserve',g.id);await render();}))+'</div>';
   return giftCard(g,controls);
  }).join('');
  if(!list.gifts.length)html+='<article><h2>Pas d’idée, pas de chocolat !</h2><p>Aucune idée cadeau pour le moment'+(list.manage?' : ajoute ta première envie.':', rappelez-le-lui !')+'</p></article>';
  return html;
 }
 function familyFields(){return '<label>Nom de la famille<input name="name" minlength="2" maxlength="60" required></label><div class="form-row"><label>Couleur<select name="palette"><option value="forest">Vert sapin</option><option value="berry">Rouge baie</option><option value="midnight">Bleu nuit</option></select></label><label>Boule de Noël<select name="ornament"><option value="stars">Étoiles dorées</option><option value="ribbon">Ruban rouge</option><option value="snow">Flocons blancs</option></select></label></div>';}
 function createView(onboarding=false){
  forms.createFamily=async data=>{const r=await write('create-family',null,{...Object.fromEntries(data),publish:data.get('publish')==='true'});sessionStorage.removeItem('noel-create-family');sessionStorage.removeItem('noel-family-account-created');await refresh(r.id);await go('family-admin');status('Ta famille est créée. Partage son code avec tes proches.');};
  return (onboarding?onboardingHeader(2)+'<h1>Créer une famille</h1><p>Ton compte est prêt. Personnalise maintenant ta famille.</p>':heading('Créer une famille','Tu pourras partager son code avec tes proches.'))+'<article class="account-form"><form id="createFamily">'+familyFields()+check('publish','Partager ma liste personnelle dans cette famille',true,'true')+'<button type="submit">Créer ma famille</button></form><p>Les listes de tes enfants restent privées jusqu’à ce que tu choisisses leurs familles.</p></article>';
 }
 function joinView(){
  const shortCodes=window.NOEL_STATUS?.family_code_digits===4;
  forms.joinFamily=async(data,form)=>{const code=data.get('code'),preview=await write('preview-family',null,{code});if(await confirmAction('Rejoindre '+preview.name+' ?','Tu gardes ton compte et tes listes actuelles.')){await write('join-family',null,{code,publish:form.elements.publish.checked});sessionStorage.removeItem('noel-join-code');await refresh(preview.id);await go('home');status('Bienvenue dans '+preview.name+' !');}};
  return heading('Rejoindre une famille','Demande son code à un administrateur de cette famille.')+'<article class="account-form"><form id="joinFamily"><label>Code famille<input name="code" required value="'+esc(sessionStorage.getItem('noel-join-code')||'')+'" '+(shortCodes?'minlength="4" maxlength="4" inputmode="numeric" pattern="[0-9]{4}" placeholder="Ex. 1234"':'maxlength="80" placeholder="Le code partagé par la famille"')+' autocomplete="off"></label>'+check('publish','Partager ma liste personnelle dans cette famille')+'<button type="submit">Rejoindre la famille</button></form><p>Tu choisiras séparément les familles qui voient les listes de tes enfants.</p>'+button('Créer une nouvelle famille','newFamily',()=>go('create'),'text-link')+'</article>';
 }
 function accountView(){
  forms.profile=async(data,form)=>{await write('profile',null,{name:data.get('name'),avatar:form.dataset.avatar||boot.account.avatar});await refresh();await render();status('Profil enregistré.');};
  if(emailRecoveryEnabled)forms.email=async data=>{const {data:r,error}=await db.functions.invoke('family-account',{body:{action:'set-email',email:data.get('email'),password:data.get('emailSecret')}});if(error)throw Error(r?.message||'Vérification indisponible. Contacte le support.');status(r.message);};
  return heading('Mon compte')+'<article class="account-form"><p>Identifiant de connexion : <strong>'+esc(boot.account.login)+'</strong></p><p class="subtle">Changer ton prénom affiché ne change pas ton identifiant.</p><form id="profile"><label>Prénom affiché<input name="name" value="'+esc(boot.account.name)+'" required maxlength="60"></label><p>Mon avatar</p><div class="avatar-picker">'+Object.keys(NOEL_AVATARS).map((a,i)=>'<button type="button" aria-label="Choisir '+esc(a)+'" aria-pressed="'+(a===boot.account.avatar)+'" '+action('avatar-'+i,b=>{$('profile').dataset.avatar=a;screen.querySelectorAll('.avatar-picker button').forEach(x=>x.setAttribute('aria-pressed',x===b));})+'>'+avatar(a)+'</button>').join('')+'</div><button type="submit">Enregistrer mon profil</button></form></article>'+(emailRecoveryEnabled?'<article class="account-form"><h2>Récupérer mon compte</h2><p>'+(boot.account.verified_at?'Adresse vérifiée : '+esc(boot.account.recovery_email):'Ajoute une adresse e-mail pour récupérer ton code personnel si tu l’oublies.')+'</p><form id="email"><label>Adresse e-mail<input name="email" type="email" required maxlength="254" autocomplete="email"></label>'+password('emailSecret','Ton code personnel actuel')+'<button type="submit">Vérifier cette adresse</button></form><p class="subtle">Un lien sera envoyé. L’adresse devient utilisable pour la récupération après confirmation.</p></article>':'<article class="account-form"><h2>Récupérer mon compte</h2><p>Code personnel oublié ? Contacte Thomas en lui indiquant ton identifiant. Après vérification de ton identité, il pourra réinitialiser ton code personnel.</p><p>Garde ton compte actuel : pas besoin d’en créer un nouveau.</p></article>');
 }
 function childManagers(l){
  return '<details class="child-sharing"><summary>Partager la gestion dans '+esc(family.name)+'</summary><p>Le gestionnaire peut modifier cette liste'+(window.NOEL_STATUS?.child_reservations?' et réserver des cadeaux.':' et ne voit pas ses réservations.')+'</p><div class="child-share-members">'+context.members.filter(m=>m.id!==user.id).map(m=>{
    const enabled=context.managers.some(x=>x.list_id===l.id&&x.user_id===m.id);
    return '<div class="child-share-member"><span>'+esc(m.name)+'</span>'+button(enabled?'Retirer l’accès':'Donner accès','manager-'+l.id+'-'+m.id,async()=>{await write('manager',l.id,{user_id:m.id,enabled:!enabled});await refresh();await render();},toggleClass(enabled))+'</div>';
   }).join('')+'</div></details>';
 }
 function childrenView(){
  forms.child=async data=>{const r=await write('child-create',null,{name:data.get('name')});let publicationError=null;if(data.get('publish')==='true'){try{await write('publish',r.id,{families:[family.id]});}catch(e){publicationError=e;}}await refresh();await go('list',r.id);if(publicationError)status('L’enfant est créé, mais sa liste n’a pas pu être partagée : '+publicationError.message,true);};
  const kids=uniqueChildren(multipleLists()?boot.lists:mainLists());
  return heading('Mes enfants','')+'<article><form id="child"><label>Prénom de l’enfant<input name="name" required maxlength="60"></label>'+check('publish','Afficher sa liste dans '+family.name,true,'true')+'<button type="submit">Ajouter un enfant</button></form></article>'+kids.map(l=>{
   const manage=button(multipleLists()?'Gérer ses listes':'Gérer sa liste','child-'+l.id,()=>multipleLists()?go('child-lists',l.child_id):go('list',l.id));
   const ownerActions=l.owner?button('Modifier son profil','child-edit-'+l.id,()=>childEdit(l),'ghost')+button('Supprimer l’enfant','child-delete-'+l.id,async()=>{if(await confirmAction('Supprimer cet enfant ?', 'Les listes de '+l.name+' seront supprimées dans toutes les familles.')){await write('child-delete',l.id);await refresh();await render();}},'ghost child-remove'):'';
   const sharing=l.owner&&!multipleLists()?childManagers(l):l.owner?'':'<p class="muted">Liste partagée avec moi.</p>';
   return '<article class="child-card"><h2>'+avatar(l.avatar)+' '+esc(l.name)+'</h2><div class="child-actions">'+manage+ownerActions+'</div>'+sharing+'</article>';
  }).join('');
 }
 async function childEdit(l){
  forms.childEdit=async(data,form)=>{await write('child-edit',l.id,{name:data.get('name'),avatar:form.dataset.avatar||l.avatar});await refresh();await go('children');};
  screen.innerHTML=heading('Profil de '+l.name)+'<article><form id="childEdit"><label>Prénom<input name="name" required maxlength="60" value="'+esc(l.name)+'"></label><div class="avatar-picker">'+Object.keys(NOEL_AVATARS).map((a,i)=>'<button type="button" aria-label="Choisir '+esc(a)+'" aria-pressed="'+(a===l.avatar)+'" '+action('childAvatar-'+i,b=>{$('childEdit').dataset.avatar=a;screen.querySelectorAll('.avatar-picker button').forEach(x=>x.setAttribute('aria-pressed',x===b));})+'>'+avatar(a)+'</button>').join('')+'</div><button type="submit">Enregistrer</button></form></article>';bind();
 }
 async function offeringsView(){
  const shares=context.shares.filter(s=>s.viewer_id===user.id);
  if(sharedOwner&&!shares.some(s=>s.owner_id===sharedOwner))sharedOwner=null;
  const owner=sharedOwner||user.id,own=owner===user.id,gifts=await read('offerings',owner);
  let sharing='';
  let html=heading('Mes cadeaux à offrir','Toutes tes réservations, toutes familles confondues.');
  if(shares.length)html+='<label class="offerings-selector">Réservations à afficher<select id="offeringsSelect"><option value="">Mes réservations</option>'+shares.map(s=>'<option value="'+esc(s.owner_id)+'" '+(s.owner_id===owner?'selected':'')+'>Réservations de '+esc(context.members.find(m=>m.id===s.owner_id)?.name||'Membre')+'</option>').join('')+'</select></label>';
  if(!own)html+='<p class="private-note">Partage en lecture seule : tu vois uniquement les cadeaux des listes auxquelles tu as accès. Les cadeaux de ta propre liste restent cachés.</p>';
  else sharing='<details class="reservation-sharing"><summary>Partager mes réservations</summary><p>Choisis un membre de '+esc(family.name)+'. Il verra uniquement les listes auxquelles il a accès.'+(window.NOEL_STATUS?.purchase_tracking?' Il verra aussi les cadeaux déjà achetés.':'')+'</p><div class="reservation-share-members">'+(context.members.filter(m=>m.id!==user.id).map(m=>{
   const enabled=context.shares.some(s=>s.owner_id===user.id&&s.viewer_id===m.id);
   return '<div class="reservation-share-member"><div class="reservation-share-person"><span class="reservation-share-avatar" aria-hidden="true">'+avatar(m.avatar)+'</span><span class="reservation-share-name">'+esc(m.name)+(enabled?'<small>Accès accordé</small>':'')+'</span></div>'+button(enabled?'Retirer le partage':'Partager','share-'+m.id,async()=>{
    await write('share',m.id,{enabled:!enabled});await refresh();await render();
    screen.querySelector('.reservation-sharing')?.setAttribute('open','');
    screen.querySelector('[data-action="share-'+m.id+'"]')?.focus({preventScroll:true});
   },toggleClass(enabled))+'</div>';
  }).join('')||'<p class="muted">Aucun autre membre dans cette famille pour le moment.</p>')+'</div></details>';

  const tracking=window.NOEL_STATUS?.purchase_tracking;
  if(tracking&&gifts.length){const count=gifts.filter(g=>g.purchased).length;html+='<div class="purchase-summary" role="status"><strong>'+count+' cadeau'+(count>1?'x':'')+' acheté'+(count>1?'s':'')+' sur '+gifts.length+'</strong>'+(own?'<p>Coche les cadeaux au fur et à mesure de tes achats.</p>':'')+'</div>';}
  const purchaseControl=g=>!tracking?'':own?'<label class="purchase-check"><input type="checkbox" '+(g.purchased?'checked':'')+' '+action('purchase-'+g.id,async input=>{try{await rpc('mf_purchase',{p_gift:g.id,p_purchased:input.checked});await render();screen.querySelector('[data-action="purchase-'+g.id+'"]')?.focus({preventScroll:true});}catch(e){input.checked=!input.checked;throw e;}})+'><span>Cadeau acheté</span></label>':'<p class="purchase-state">'+(g.purchased?'✓ Acheté':'À acheter')+'</p>';
  const grouped=new Map();for(const g of gifts){if(!grouped.has(g.recipient))grouped.set(g.recipient,[]);grouped.get(g.recipient).push(g);}for(const [recipient,rows] of grouped){html+='<section class="offering-group"><h2>Pour '+esc(recipient)+'</h2>'+rows.map(g=>{const cancel=own?button('Annuler ma réservation','cancel-'+g.id,async()=>{if(await confirmAction('Annuler cette réservation ?',g.private?'Le cadeau redeviendra disponible.':g.title)){await write('release',g.id);await render();}},'ghost action-remove'):'';const controls=tracking?'<div class="purchase-row">'+purchaseControl(g)+cancel+'</div>':cancel||'<p class="muted">Réservé</p>';return g.private?'<article class="gift-card'+(g.purchased?' bought':'')+'"><p>Tu n’as plus accès à cette liste.</p><div class="gift-actions">'+controls+'</div></article>':giftCard(g,controls);}).join('')+'</section>';}

  return html+(gifts.length?'':'<article><p>Aucune réservation à afficher.</p></article>')+sharing;
 }

 function listCsv(rows){
  const cell=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text)||/^[\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
  const columns=[['Famille','family'],['Liste','list_name'],['Type','list_type'],['Responsable','owner'],['Identifiant liste','list_id'],['Identifiant cadeau','gift_id'],['Cadeau','title'],['Description','description'],['Lien boutique','url'],['Favori','favorite'],['Seconde main acceptée','second_hand']];
  return '\ufeff'+[columns.map(c=>cell(c[0])).join(';'),...rows.map(row=>columns.map(([,key])=>cell(typeof row[key]==='boolean'?(row[key]?'Oui':'Non'):row[key])).join(';'))].join('\r\n')+'\r\n';
 }
 async function exportLists(){const rows=await rpc('mf_export_lists',{p_family:family.id});const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');const name=family.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'')||'famille';const url=URL.createObjectURL(new Blob([listCsv(rows)],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='listes-'+name+'-'+date+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('Export CSV téléchargé : '+new Set(rows.map(r=>r.list_id)).size+' liste(s).');}

 async function adminView(){
  const admin=await read('admin');
  forms.familyOptions=async data=>{status('');await rpc('mf_family_options',{p_family:family.id,p_options:{meals:data.get('meals')==='true',santa:data.get('santa')==='true'}});await refresh();await render();status('Options de la famille enregistrées.');};
  forms.settings=async data=>{await write('settings',null,Object.fromEntries(data));await refresh();await render();status('Famille mise à jour.');};
  forms.familyYear=async data=>{await rpc('mf_family_year',{p_family:family.id,p_year:Number(data.get('year'))});await refresh();await render();status('Année mise à jour.');};
  setTimeout(()=>{const f=$('settings');if(f){f.elements.name.value=family.name;f.elements.palette.value=family.palette;f.elements.ornament.value=family.ornament==='photo'?'stars':family.ornament;}},0);
  return heading('Gérer ma famille',family.name)+button('Suivi des cadeaux','giftMonitoring',()=>go('admin-gifts'))+(window.NOEL_STATUS?.list_export?'<article class="list-export"><h2>Exporter les listes</h2><p>Télécharge les listes et idées cadeaux partagées dans cette famille, y compris les listes vides. Le fichier contient les descriptions, liens, favoris et préférences de seconde main. Il ne contient pas les réservations.</p>'+button('Exporter les listes en CSV','exportLists',exportLists)+'</article>':'')+(window.NOEL_STATUS?.family_options?'<article><h2>Options de la famille</h2><p>Choisis les rubriques visibles dans le menu de cette famille. Les données restent conservées si tu désactives une option.</p><form id="familyOptions">'+check('meals','Les repas',family.options?.meals!==false,'true')+check('santa','Secret Santa',family.options?.santa!==false,'true')+'<button type="submit">Enregistrer les options</button></form></article>':'')+(window.NOEL_STATUS?.family_year?'<article><h2>Année de Noël</h2><form id="familyYear"><label>Année<input type="number" name="year" required min="2000" max="2100" step="1" value="'+family.year+'"></label><button type="submit">Enregistrer l’année</button></form></article>':'')+'<article><h2>Inviter mes proches</h2><p>Code famille : <strong id="familyCode">'+esc(admin.invite_code)+'</strong></p>'+button('Copier le code','copyCode',async()=>{await navigator.clipboard.writeText(admin.invite_code);status('Code copié.');})+'<p class="subtle">Ce code permet de rejoindre la famille. Partage-le uniquement avec tes proches.</p></article><article><h2>Personnaliser</h2><form id="settings">'+familyFields()+(family.ornament==='photo'?'<p>La boule photo de votre famille est conservée.</p>':'')+'<button type="submit">Enregistrer</button></form></article><h2>Les membres</h2>'+context.members.map(m=>'<article class="member-card"><div><strong>'+esc(m.name)+'</strong><p>'+ (m.role==='admin'?'Administrateur':'Membre')+(m.organizer?' · Organisateur Secret Santa':'')+'</p></div><div class="member-actions">'+button(m.role==='admin'?'Passer membre':'Nommer administrateur','role-'+m.id,async()=>{if(await confirmAction('Modifier le rôle de '+m.name+' ?','Ce changement concerne uniquement cette famille.')){await write('member',m.id,{role:m.role==='admin'?'member':'admin',organizer:m.organizer});await refresh();await render();}},'ghost')+button(m.organizer?'Retirer l’organisation':'Déléguer le Secret Santa','organizer-'+m.id,async()=>{await write('member',m.id,{role:m.role,organizer:!m.organizer});await refresh();await render();},toggleClass(m.organizer))+button('Retirer de la famille','remove-'+m.id,async()=>{if(await confirmAction('Retirer '+m.name+' de cette famille ?','Son compte et ses listes dans les autres familles seront conservés.')){await write('member',m.id,{remove:true});await refresh();await go('home');}},'ghost member-remove')+'</div></article>').join('');
 }
 async function adminGiftsView(){const rows=await read('admin-gifts');return heading('Suivi des cadeaux','Les listes que tu gères restent masquées pour préserver la surprise.')+rows.map(g=>'<p>Pour '+esc(g.recipient)+'</p>'+giftCard(g,g.reserved?reservationStatus(g):'<p>Disponible</p>')).join('');}
 const people=()=>[...context.members.map(m=>({...m,user_id:m.id})),...uniqueChildren(context.lists).map(l=>({id:l.child_id,child_id:l.child_id,name:l.name}))];
 async function mealsView(){
  let editingKey=null;const data=await read('meals'),members=people(),kids=uniqueChildren(boot.lists.filter(l=>l.owner&&l.families.includes(family.id)));
  forms.meal=async data=>{const payload=Object.fromEntries(data);payload.key=editingKey;if(payload.starts_at)payload.starts_at=new Date(payload.starts_at).toISOString();await write('meal-save',null,payload);await render();};
  return heading('Les repas de famille',family.name)+(family.role==='admin'?'<details class="panel add-form" id="mealComposer"><summary>Ajouter un repas</summary><form id="meal"><label>Titre<input name="title" required maxlength="100"></label><label>Date et heure<input name="starts_at" type="datetime-local"></label><button type="submit">Ajouter</button></form></details>':'')+data.meals.map((m,i)=>{const attendance=data.attendance.filter(a=>a.meal_key===m.key),attending=attendance.some(a=>a.user_id===user.id);return '<article class="meal-card"><h2>'+esc(m.title)+'</h2>'+(family.role==='admin'?'<div class="meal-admin-actions">'+button('Modifier','editMeal-'+i,()=>{editingKey=m.key;$('mealComposer').open=true;const f=$('meal');f.elements.title.value=m.title;f.elements.starts_at.value=m.starts_at?new Date(new Date(m.starts_at)-new Date(m.starts_at).getTimezoneOffset()*60000).toISOString().slice(0,16):'';f.scrollIntoView({block:'center'});},'ghost')+button('Supprimer','deleteMeal-'+i,async()=>{if(await confirmAction('Supprimer ce repas ?',m.title)){await write('meal-delete',null,{key:m.key});await render();}},'ghost')+'</div>':'')+(m.starts_at?'<p>'+esc(new Date(m.starts_at).toLocaleString('fr-FR'))+'</p>':'')+'<p>Présents : '+esc(attendance.map(a=>members.find(p=>a.child_id?p.child_id===a.child_id:p.user_id===a.user_id)?.name||'Membre').join(', ')||'Personne pour le moment')+'</p><div class="meal-attendance-actions">'+button(attending?'Je ne viens plus':'Je participe','attend-'+i,async()=>{await write('attend',null,{key:m.key,enabled:!attending});await render();},toggleClass(attending))+kids.map(k=>{const yes=attendance.some(a=>a.child_id===k.child_id);return button((yes?'Retirer ':'Ajouter ')+esc(k.name),'attend-'+i+'-'+k.id,async()=>{await write('attend',null,{key:m.key,child_id:k.child_id,enabled:!yes});await render();},toggleClass(yes));}).join('')+'</div><h3>Qui apporte quoi ?</h3><div class="meal-contributions">'+['Apéro','Entrée','Plat','Dessert'].map((category,j)=>{const c=data.contributions.filter(c=>c.meal_key===m.key&&c.category===category),mine=c.some(c=>c.user_id===user.id);return '<div class="meal-contribution"><div class="meal-contribution-info"><strong>'+esc(category)+'</strong><span>'+esc(c.map(c=>context.members.find(x=>x.id===c.user_id)?.name||'Membre').join(', ')||'À vous de jouer')+'</span></div>'+button(mine?'Je n’apporte plus':'J’apporte','contribution-'+i+'-'+j,async()=>{await write('contribute',null,{key:m.key,category,enabled:!mine});await render();},toggleClass(mine))+'</div>';}).join('')+'</div></article>';}).join('');
 }
 async function santaView(){
  const data=await read('santa'),roster=people(),name=e=>roster.find(p=>e?.child_id?p.child_id===e.child_id:p.user_id===e?.user_id)?.name||'Participant';
  const personal=data.entries.filter(e=>e.user_id===user.id||e.child_id&&boot.lists.some(l=>l.child_id===e.child_id&&l.owner)).flatMap(e=>{const assignment=data.assignments.find(a=>a.giver_id===e.id);return assignment?['<p>'+esc(name(e))+' offre à <strong>'+esc(name(data.entries.find(x=>x.id===assignment.recipient_id)))+'</strong></p>']:[];});
  let html=heading('Secret Santa',family.name)+(personal.length?'<article class="santa-personal"><h2>Mon Secret Santa</h2>'+personal.join('')+'</article>':'');
  if(!data.organizer)return html;
  html+='<article class="santa-organizer"><h2>Organiser le tirage</h2><p>'+data.entries.length+' participant(s) · '+(data.drawn?'tirage effectué':'tirage à préparer')+'</p>'+roster.map((p,i)=>{const enabled=data.entries.some(e=>p.child_id?e.child_id===p.child_id:e.user_id===p.user_id);return '<div class="santa-participant"><span>'+esc(p.name)+'</span>'+(data.drawn?(enabled?'<span class="santa-selected">✓ Participant</span>':''):button(enabled?'Retirer':'Ajouter','santa-person-'+i,async()=>{await write('santa-entry',p.child_id?null:p.user_id,{child_id:p.child_id,enabled:!enabled});await render();},toggleClass(enabled)))+'</div>';}).join('')+'<div class="form-actions santa-draw-actions">'+button(data.drawn?'Refaire le tirage':'Tirage aléatoire','draw',async()=>{if(await confirmAction('Valider le tirage ?',data.drawn?'Les attributions existantes seront remplacées.':'Chaque participant recevra un destinataire.')){await write('santa-draw');await render();}})+button('Attributions manuelles','manual',async()=>{const pairs=data.drawn?await read('santa-admin'):[];forms.manual=async data=>{const pairs=Array.from(data,([giver,recipient])=>({giver,recipient}));if(await confirmAction('Enregistrer ces attributions ?','Les participants devront consulter leur destinataire.')){await write('santa-manual',null,{pairs});await render();}};$('manualArea').innerHTML='<form id="manual">'+data.entries.map(e=>'<label>'+esc(name(e))+' offre à<select name="'+e.id+'" required><option value="">Choisir</option>'+data.entries.filter(x=>x.id!==e.id).map(x=>'<option value="'+x.id+'" '+(pairs.some(a=>a.giver_id===e.id&&a.recipient_id===x.id)?'selected':'')+'>'+esc(name(x))+'</option>').join('')+'</select></label>').join('')+'<button type="submit">Enregistrer</button></form>';bind();},'ghost')+(data.drawn?button('Réinitialiser','reset',async()=>{if(await confirmAction('Réinitialiser le tirage ?','Les participants resteront sélectionnés.')){await write('santa-reset');await render();}},'ghost'):'')+'</div><div id="manualArea"></div></article>';return html;
 }
 $('menuToggle').onclick=()=>{closeProfile();$('navigationDialog').showModal();$('menuToggle').setAttribute('aria-expanded','true');document.body.classList.add('navigation-open');};$('closeNavigation').onclick=closeMenu;
 $('navigationDialog').addEventListener('close',()=>{$('menuToggle').setAttribute('aria-expanded','false');document.body.classList.remove('navigation-open');});
 $('profileToggle').onclick=()=>{const open=$('profileMenu').classList.contains('hidden');$('profileMenu').classList.toggle('hidden',!open);$('profileToggle').setAttribute('aria-expanded',open);};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('profileMenu').classList.contains('hidden')){closeProfile();$('profileToggle').focus({preventScroll:true});}});
 document.addEventListener('click',e=>{if(!e.target.closest('.header-user'))closeProfile();});
 $('changeAvatar').textContent='Mon compte';$('changeAvatar').onclick=()=>go('account');
 $('logout').onclick=()=>busy($('logout'),async()=>{await db.auth.signOut();user=null;boot=null;family=null;context=null;sharedOwner=null;closeMenu();closeProfile();chrome();await go('home');});
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>busy(b,async()=>{sharedOwner=null;if(!user&&b.dataset.tab==='create'){return beginFamilyOnboarding();}return go(b.dataset.tab);}));
 window.addEventListener('resize',()=>screen.querySelectorAll('.description-toggle').forEach(b=>{if(b.getAttribute('aria-expanded')!=='true')b.classList.toggle('hidden',b.previousElementSibling.scrollHeight<=b.previousElementSibling.clientHeight+1);}));
 async function start(){const {data,error}=await db.auth.getSession();if(error)throw error;user=data.session?.user||null;if(user)await refresh();else chrome();if(sessionStorage.getItem('noel-create-family')==='true')page='family-onboarding';if(user&&sessionStorage.getItem('noel-join-code')){try{const code=sessionStorage.getItem('noel-join-code'),preview=await write('preview-family',null,{code});await write('join-family',null,{code,publish:sessionStorage.getItem('noel-join-publish')==='true'});sessionStorage.removeItem('noel-join-code');sessionStorage.removeItem('noel-join-publish');await refresh(preview.id);page='home';}catch(e){page='join';status('Impossible de rejoindre la famille : '+e.message,true);}}if(recovery.has('account'))page='recover-confirm';await render();const install=document.createElement('script');install.src='install.js?v=2';document.body.append(install);const photo=document.querySelector('.family-ornament-photo');if(photo&&!photo.classList.contains('hidden')){await photo.decode().catch(()=>{});photo.classList.add('is-arriving');}}
 start().catch(e=>status(e.message,true));
})();
