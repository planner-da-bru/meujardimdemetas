'use strict';
/* Sincronização com o Supabase e instalação como app. */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(()=>{});
navigator.storage?.persist?.().catch(()=>{});

(async () => {
  await window.pronto;
  const cfg = window.CONFIG || {};
  const barra = document.createElement('div');
  barra.style.cssText = 'margin-top:10px;text-align:center';
  const botao = document.createElement('button');
  botao.type = 'button'; botao.textContent = '☁️ Conta';
  const nav = document.querySelector('#nav');
  nav.appendChild(botao);
  if (!cfg.url || !cfg.chave || !window.supabase) {
    botao.onclick = () => toast(window.supabase ? 'Preencha o arquivo config.js para ligar a nuvem.' : 'Sem internet: a nuvem volta quando conectar.');
    return;
  }
  const sb = window.supabase.createClient(cfg.url, cfg.chave);
  let usuario = null, ocupado = false, denovo = false;
  const linha = r => ({ id: r.id, u: r.u, dados: r });

  async function enviar(lista) {
    for (let i = 0; i < lista.length; i += 10) {
      const { error } = await sb.from('registros').upsert(lista.slice(i, i + 10).map(linha), { onConflict: 'user_id,id' });
      if (error) throw error;
    }
  }

  async function sincronizar() {
    if (!usuario) return;
    if (ocupado) { denovo = true; return; }
    ocupado = true; status('Sincronizando…');
    try {
      const remoto = new Map();
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from('registros').select('id,u').order('id').range(de, de + 999);
        if (error) throw error;
        data.forEach(x => remoto.set(x.id, Number(x.u)));
        if (data.length < 1000) break;
      }
      const baixar = [...remoto].filter(([id, u]) => !R.has(id) || R.get(id).u < u).map(x => x[0]);
      let mudou = false;
      for (let i = 0; i < baixar.length; i += 20) {
        const { data, error } = await sb.from('registros').select('dados').in('id', baixar.slice(i, i + 20));
        if (error) throw error;
        data.forEach(x => { if (absorb(x.dados)) mudou = true; });
      }
      await enviar([...R.values()].filter(r => !(remoto.get(r.id) >= r.u)));
      status('✓ Salvo na nuvem');
      if (mudou) render();
    } catch (e) {
      status('⚠ Salvo só neste aparelho');
      toast('Não consegui falar com a nuvem. Vou tentar de novo.');
    }
    ocupado = false;
    if (denovo) { denovo = false; sincronizar(); }
  }

  // toda alteração feita no app vai para a nuvem
  push = lista => {
    if (!usuario) return;
    enviar(lista).then(() => status('✓ Salvo na nuvem'), () => status('⚠ Salvo só neste aparelho'));
  };

  function entrarComo(user) {
    if (user?.id === usuario?.id) return;
    usuario = user;
    if (!user) return status('✓ Salvo neste aparelho');
    let dono = null; try { dono = localStorage.getItem('jardim-dono') } catch (e) {}
    if (dono && dono !== user.id) { R.clear(); cache.clear(); try { idb.transaction('r', 'readwrite').objectStore('r').clear() } catch (e) {} render(true); }
    try { localStorage.setItem('jardim-dono', user.id) } catch (e) {}
    sincronizar();
  }

  function telaConta() {
    const dlg = document.querySelector('#dlg');
    if (usuario) {
      dlg.innerHTML = `<h2>Minha conta</h2><p style="margin:10px 0">${esc(usuario.email)}</p><div class="row wrap"><button id="c-sync" class="p">Sincronizar agora</button><button id="c-sair">Sair</button><button id="c-fechar">Fechar</button></div>`;
      dlg.showModal();
      $('#c-sync').onclick = () => { dlg.close(); sincronizar(); };
      $('#c-sair').onclick = async () => { dlg.close(); await sb.auth.signOut(); toast('Você saiu.'); };
      $('#c-fechar').onclick = () => dlg.close();
      return;
    }
    dlg.innerHTML = `<form><h2>Entrar no meu jardim</h2><label>E-mail<input type="email" name="email" autocomplete="email" required></label><label>Senha<input type="password" name="senha" autocomplete="current-password" minlength="8" required></label><p id="c-msg" role="status" style="margin-top:8px"></p><div class="row between wrap" style="margin-top:12px"><button type="button" id="c-fechar">Agora não</button><button name="acao" value="criar">Criar conta</button><button class="p" name="acao" value="entrar" id="c-entrar">Entrar</button></div></form>`;
    dlg.showModal();
    $('#c-fechar').onclick = () => dlg.close();
    const f = dlg.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      const dados = { email: f.elements.email.value.trim(), password: f.elements.senha.value };
      const criar = e.submitter?.value === 'criar';
      const { data, error } = criar
        ? await sb.auth.signUp({ ...dados, options: { emailRedirectTo: location.href.split('#')[0] } })
        : await sb.auth.signInWithPassword(dados);
      if (error) { $('#c-msg').textContent = 'Não deu certo: ' + error.message; return; }
      if (!data.session) { $('#c-msg').textContent = 'Confirme pelo link enviado ao seu e-mail e depois toque em Entrar.'; return; }
      dlg.close(); entrarComo(data.session.user);
    };
  }
  botao.onclick = telaConta;

  sb.auth.onAuthStateChange((evento, sessao) => setTimeout(() => entrarComo(sessao?.user || null), 0));
  const { data } = await sb.auth.getSession();
  if (data.session) entrarComo(data.session.user); else telaConta();
  addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
})();
