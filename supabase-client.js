/* ================= COFIN — CLIENTE DE AUTENTICAÇÃO SUPABASE ================= */
(function (globalScope) {
  'use strict';

  let _client = null;
  let _configured = false;
  let _session = null;
  let _profile = null;
  let _initPromise = null;
  const _listeners = new Set();
  let _authSubRegistered = false;

  async function lerConfiguracaoSupabase() {
    try {
      if (globalScope.electronAPI && typeof globalScope.electronAPI.getSupabaseConfig === 'function') {
        const cfg = await globalScope.electronAPI.getSupabaseConfig();
        if (cfg && typeof cfg === 'object') {
          return {
            url: String(cfg.url || '').trim(),
            anonKey: String(cfg.anonKey || '').trim()
          };
        }
      }
    } catch (err) {
      console.warn('[CofinAuth] Falha ao ler configuração Supabase via IPC:', err && err.message ? err.message : err);
    }
    if (globalScope.__COFIN_SUPABASE_CONFIG__ && typeof globalScope.__COFIN_SUPABASE_CONFIG__ === 'object') {
      return {
        url: String(globalScope.__COFIN_SUPABASE_CONFIG__.url || '').trim(),
        anonKey: String(globalScope.__COFIN_SUPABASE_CONFIG__.anonKey || '').trim()
      };
    }
    return { url: '', anonKey: '' };
  }

  function construirPerfilFallback(user) {
    if (!user) return null;
    const meta = user.user_metadata || {};
    const email = String(user.email || '').trim();
    const nome = String(meta.name || meta.full_name || (email ? email.split('@')[0] : 'Usuário')).trim();
    return {
      id: user.id || '',
      email,
      name: nome || 'Usuário'
    };
  }

  async function getProfile(userId) {
    if (!_client || !userId) return construirPerfilFallback(_session && _session.user);
    try {
      const { data, error } = await _client
        .from('profiles')
        .select('id, email, name')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data) {
        const fallback = construirPerfilFallback(_session && _session.user);
        _profile = {
          id: data.id || userId,
          email: data.email || (fallback ? fallback.email : ''),
          name: (data.name && String(data.name).trim()) || (fallback ? fallback.name : 'Usuário')
        };
        return _profile;
      }
    } catch (err) {
      console.warn('[CofinAuth] Falha ao consultar public.profiles:', err && err.message ? err.message : err);
    }
    _profile = construirPerfilFallback(_session && _session.user);
    return _profile;
  }

  function notificarListeners(event, session, profile) {
    _listeners.forEach((cb) => {
      try {
        cb(event, session, profile);
      } catch (e) {
        console.warn('[CofinAuth] Erro em listener onAuthStateChange:', e);
      }
    });
  }

  function registrarAuthStateListener() {
    if (!_client || _authSubRegistered) return;
    _authSubRegistered = true;
    try {
      _client.auth.onAuthStateChange(async (event, session) => {
        _session = session || null;
        if (_session && _session.user) {
          _profile = await getProfile(_session.user.id);
        } else {
          _profile = null;
        }
        notificarListeners(event, _session, _profile);
      });
    } catch (err) {
      console.warn('[CofinAuth] Erro ao registrar onAuthStateChange:', err && err.message ? err.message : err);
    }
  }

  async function init(forcarRecarga = false) {
    if (_initPromise && !forcarRecarga) return _initPromise;

    _initPromise = (async () => {
      try {
        const { url, anonKey } = await lerConfiguracaoSupabase();
        const lib = globalScope.supabase;

        if (!url || !anonKey || !lib || typeof lib.createClient !== 'function') {
          _configured = false;
          _client = null;
          _session = null;
          _profile = null;
          return { configured: false, session: null, profile: null };
        }

        if (!_client || forcarRecarga) {
          _client = lib.createClient(url, anonKey, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: false
            }
          });
          _authSubRegistered = false;
        }

        _configured = true;
        registrarAuthStateListener();

        try {
          const { data, error } = await _client.auth.getSession();
          if (error) {
            console.warn('[CofinAuth] getSession retornou erro:', error.message || error);
            _session = null;
            _profile = null;
          } else {
            _session = (data && data.session) ? data.session : null;
            _profile = (_session && _session.user)
              ? await getProfile(_session.user.id)
              : null;
          }
        } catch (netErr) {
          console.warn('[CofinAuth] Sem conexão ao verificar sessão Supabase:', netErr && netErr.message ? netErr.message : netErr);
          _session = null;
          _profile = null;
        }

        return {
          configured: _configured,
          session: _session,
          profile: _profile
        };
      } catch (err) {
        console.warn('[CofinAuth] Erro ao inicializar cliente Supabase:', err && err.message ? err.message : err);
        _configured = false;
        _client = null;
        _session = null;
        _profile = null;
        return { configured: false, session: null, profile: null };
      }
    })();

    return _initPromise;
  }

  async function garantirCliente() {
    if (!_client) {
      await init();
    }
    if (!_client) {
      throw new Error('SUPABASE_NOT_CONFIGURED');
    }
    return _client;
  }

  async function signIn(email, password) {
    try {
      const client = await garantirCliente();
      const { data, error } = await client.auth.signInWithPassword({
        email: String(email || '').trim(),
        password: String(password || '')
      });
      if (error) return { session: null, user: null, profile: null, error };

      _session = (data && data.session) ? data.session : null;
      const user = (data && data.user) || (_session && _session.user) || null;
      _profile = user ? await getProfile(user.id) : null;
      return { session: _session, user, profile: _profile, error: null };
    } catch (error) {
      return { session: null, user: null, profile: null, error };
    }
  }

  async function signUp(name, email, password) {
    try {
      const client = await garantirCliente();
      const nomeLimpo = String(name || '').trim();
      const emailLimpo = String(email || '').trim();
      const { data, error } = await client.auth.signUp({
        email: emailLimpo,
        password: String(password || ''),
        options: {
          data: { name: nomeLimpo }
        }
      });
      if (error) return { session: null, user: null, profile: null, needsEmailConfirmation: false, error };

      _session = (data && data.session) ? data.session : null;
      const user = (data && data.user) || (_session && _session.user) || null;
      const needsEmailConfirmation = Boolean(user && !_session);
      _profile = (_session && user)
        ? await getProfile(user.id)
        : (user ? { id: user.id, email: emailLimpo, name: nomeLimpo } : null);

      return { session: _session, user, profile: _profile, needsEmailConfirmation, error: null };
    } catch (error) {
      return { session: null, user: null, profile: null, needsEmailConfirmation: false, error };
    }
  }

  async function signOut() {
    try {
      if (_client) {
        const { error } = await _client.auth.signOut();
        _session = null;
        _profile = null;
        notificarListeners('SIGNED_OUT', null, null);
        return { error: error || null };
      }
      _session = null;
      _profile = null;
      notificarListeners('SIGNED_OUT', null, null);
      return { error: null };
    } catch (error) {
      _session = null;
      _profile = null;
      return { error };
    }
  }

  async function updatePassword(newPassword) {
    try {
      const client = await garantirCliente();
      const { data, error } = await client.auth.updateUser({
        password: String(newPassword || '')
      });
      if (error) return { user: null, error };
      return { user: data ? data.user : null, error: null };
    } catch (error) {
      return { user: null, error };
    }
  }

  async function resetPasswordForEmail(email) {
    try {
      const client = await garantirCliente();
      const emailLimpo = String(email || '').trim().toLowerCase();
      if (!emailLimpo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) {
        return { error: new Error('INVALID_EMAIL') };
      }
      const { error } = await client.auth.resetPasswordForEmail(emailLimpo);
      return { error: error || null };
    } catch (error) {
      return { error };
    }
  }

  function onAuthStateChange(callback) {
    if (typeof callback !== 'function') return () => {};
    _listeners.add(callback);
    return () => _listeners.delete(callback);
  }

  const CofinAuth = {
    init,
    signIn,
    signUp,
    signOut,
    updatePassword,
    resetPasswordForEmail,
    getProfile,
    onAuthStateChange,
    getClient: () => _client,
    isConfigured: () => _configured,
    getSession: () => _session,
    getCurrentProfile: () => _profile
  };

  /* ================= API DE WORKSPACES E CONVITES (FASE 3) ================= */
  async function garantirSessaoAtiva() {
    const client = await garantirCliente();
    if (_session && _session.user) {
      return { client, user: _session.user };
    }
    const { data, error } = await client.auth.getSession();
    if (error || !data || !data.session || !data.session.user) {
      throw new Error('AUTH_REQUIRED');
    }
    _session = data.session;
    return { client, user: _session.user };
  }

  function extrairRelacaoUnica(rel) {
    if (!rel) return null;
    return Array.isArray(rel) ? (rel[0] || null) : rel;
  }

  function erroChaveDuplicada(err) {
    if (!err) return false;
    const code = String(err.code || '');
    const msg = String(err.message || err.details || '').toLowerCase();
    return code === '23505' || msg.includes('duplicate key') || msg.includes('unique constraint');
  }

  async function listWorkspaces() {
    try {
      const { client, user } = await garantirSessaoAtiva();

      const [membersRes, prefsRes] = await Promise.all([
        client
          .from('workspace_members')
          .select('role, joined_at, workspace_id, workspaces ( id, name, kind, owner_id, created_at )')
          .eq('user_id', user.id),
        client
          .from('user_preferences')
          .select('active_workspace_id')
          .eq('user_id', user.id)
          .maybeSingle()
      ]);

      if (membersRes.error) {
        return { workspaces: [], activeWorkspaceId: null, error: membersRes.error };
      }

      const rows = Array.isArray(membersRes.data) ? membersRes.data : [];
      const workspaces = rows
        .map((row) => {
          const ws = extrairRelacaoUnica(row.workspaces);
          if (!ws || !ws.id) return null;
          return {
            id: ws.id,
            name: ws.name || '',
            kind: ws.kind === 'shared' ? 'shared' : 'personal',
            owner_id: ws.owner_id || null,
            created_at: ws.created_at || null,
            role: row.role === 'owner' ? 'owner' : 'member',
            joined_at: row.joined_at || null
          };
        })
        .filter(Boolean);

      workspaces.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'personal' ? -1 : 1;
        return String(a.created_at || '').localeCompare(String(b.created_at || ''))
          || String(a.name || '').localeCompare(String(b.name || ''));
      });

      const prefId = (!prefsRes.error && prefsRes.data && prefsRes.data.active_workspace_id)
        ? prefsRes.data.active_workspace_id
        : null;
      const prefValido = prefId && workspaces.some((w) => w.id === prefId);
      const personalWs = workspaces.find((w) => w.kind === 'personal');
      const activeWorkspaceId = prefValido
        ? prefId
        : (personalWs ? personalWs.id : (workspaces[0] ? workspaces[0].id : null));

      return { workspaces, activeWorkspaceId, error: null };
    } catch (error) {
      return { workspaces: [], activeWorkspaceId: null, error };
    }
  }

  async function setActiveWorkspace(workspaceId) {
    try {
      const { client, user } = await garantirSessaoAtiva();
      if (!workspaceId) return { error: new Error('WORKSPACE_ID_REQUIRED') };

      const upd = await client
        .from('user_preferences')
        .update({ active_workspace_id: workspaceId })
        .eq('user_id', user.id)
        .select('user_id');

      if (!upd.error && Array.isArray(upd.data) && upd.data.length > 0) {
        return { error: null };
      }

      if (!upd.error && (!upd.data || upd.data.length === 0)) {
        const ins = await client
          .from('user_preferences')
          .insert({ user_id: user.id, active_workspace_id: workspaceId });
        return { error: ins.error || null };
      }

      return { error: upd.error || null };
    } catch (error) {
      return { error };
    }
  }

  async function createWorkspace(name) {
    try {
      const { client, user } = await garantirSessaoAtiva();
      const nomeLimpo = String(name || '').trim();
      if (!nomeLimpo) {
        return { workspace: null, error: new Error('WORKSPACE_NAME_REQUIRED') };
      }

      const { data: ws, error: wsErr } = await client
        .from('workspaces')
        .insert({
          name: nomeLimpo,
          kind: 'shared',
          owner_id: user.id
        })
        .select('id, name, kind, owner_id, created_at')
        .single();

      if (wsErr || !ws) {
        return { workspace: null, error: wsErr || new Error('WORKSPACE_CREATE_FAILED') };
      }

      const { error: memErr } = await client
        .from('workspace_members')
        .insert({
          workspace_id: ws.id,
          user_id: user.id,
          role: 'owner'
        });

      if (memErr && !erroChaveDuplicada(memErr)) {
        return { workspace: null, error: memErr };
      }

      return {
        workspace: {
          id: ws.id,
          name: ws.name,
          kind: ws.kind === 'shared' ? 'shared' : 'personal',
          owner_id: ws.owner_id,
          created_at: ws.created_at,
          role: 'owner'
        },
        error: null
      };
    } catch (error) {
      return { workspace: null, error };
    }
  }

  async function renameWorkspace(workspaceId, newName) {
    try {
      const { client, user } = await garantirSessaoAtiva();
      const nomeLimpo = String(newName || '').trim();
      if (!workspaceId) return { workspace: null, error: new Error('WORKSPACE_ID_REQUIRED') };
      if (!nomeLimpo) return { workspace: null, error: new Error('WORKSPACE_NAME_REQUIRED') };

      const { data, error } = await client
        .from('workspaces')
        .update({ name: nomeLimpo })
        .eq('id', workspaceId)
        .eq('owner_id', user.id)
        .eq('kind', 'shared')
        .select('id, name, kind, owner_id, created_at')
        .maybeSingle();

      if (error) return { workspace: null, error };
      return { workspace: data || null, error: null };
    } catch (error) {
      return { workspace: null, error };
    }
  }

  async function deleteWorkspace(workspaceId) {
    try {
      const { client, user } = await garantirSessaoAtiva();
      if (!workspaceId) return { error: new Error('WORKSPACE_ID_REQUIRED') };

      const { error } = await client
        .from('workspaces')
        .delete()
        .eq('id', workspaceId)
        .eq('owner_id', user.id)
        .eq('kind', 'shared');

      return { error: error || null };
    } catch (error) {
      return { error };
    }
  }

  async function listMembers(workspaceId) {
    try {
      const { client } = await garantirSessaoAtiva();
      if (!workspaceId) return { members: [], error: new Error('WORKSPACE_ID_REQUIRED') };

      const joinRes = await client
        .from('workspace_members')
        .select('user_id, role, joined_at, profiles ( id, name, email )')
        .eq('workspace_id', workspaceId)
        .order('joined_at', { ascending: true });

      let members = [];

      if (!joinRes.error && Array.isArray(joinRes.data)) {
        members = joinRes.data.map((row) => {
          const prof = extrairRelacaoUnica(row.profiles);
          const email = (prof && prof.email) ? String(prof.email) : '';
          const name = (prof && prof.name && String(prof.name).trim())
            || (email ? email.split('@')[0] : '');
          return {
            user_id: row.user_id,
            role: row.role === 'owner' ? 'owner' : 'member',
            joined_at: row.joined_at || null,
            name,
            email
          };
        });
      } else {
        const memRes = await client
          .from('workspace_members')
          .select('user_id, role, joined_at')
          .eq('workspace_id', workspaceId)
          .order('joined_at', { ascending: true });

        if (memRes.error) return { members: [], error: memRes.error };

        const rawMembers = Array.isArray(memRes.data) ? memRes.data : [];
        const userIds = rawMembers.map((m) => m.user_id).filter(Boolean);
        const profMap = new Map();

        if (userIds.length > 0) {
          const profRes = await client
            .from('profiles')
            .select('id, name, email')
            .in('id', userIds);
          if (!profRes.error && Array.isArray(profRes.data)) {
            profRes.data.forEach((p) => {
              if (p && p.id) profMap.set(p.id, p);
            });
          }
        }

        members = rawMembers.map((row) => {
          const prof = profMap.get(row.user_id);
          const email = (prof && prof.email) ? String(prof.email) : '';
          const name = (prof && prof.name && String(prof.name).trim())
            || (email ? email.split('@')[0] : '');
          return {
            user_id: row.user_id,
            role: row.role === 'owner' ? 'owner' : 'member',
            joined_at: row.joined_at || null,
            name,
            email
          };
        });
      }

      members.sort((a, b) => {
        if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
        return String(a.joined_at || '').localeCompare(String(b.joined_at || ''));
      });

      return { members, error: null };
    } catch (error) {
      return { members: [], error };
    }
  }

  async function removeMember(workspaceId, userId) {
    try {
      const { client } = await garantirSessaoAtiva();
      if (!workspaceId || !userId) {
        return { error: new Error('MEMBER_PARAMS_REQUIRED') };
      }

      const { error } = await client
        .from('workspace_members')
        .delete()
        .eq('workspace_id', workspaceId)
        .eq('user_id', userId);

      return { error: error || null };
    } catch (error) {
      return { error };
    }
  }

  async function inviteByEmail(workspaceId, email) {
    try {
      const { client, user } = await garantirSessaoAtiva();
      const normEmail = String(email || '').trim().toLowerCase();
      if (!workspaceId) return { invitation: null, error: new Error('WORKSPACE_ID_REQUIRED') };
      if (!normEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail)) {
        return { invitation: null, error: new Error('INVALID_EMAIL') };
      }
      if (user.email && String(user.email).trim().toLowerCase() === normEmail) {
        return { invitation: null, error: new Error('INVITE_SELF_ERROR') };
      }

      const existing = await client
        .from('workspace_invitations')
        .select('id')
        .eq('workspace_id', workspaceId)
        .eq('email', normEmail)
        .eq('status', 'pending')
        .maybeSingle();

      if (!existing.error && existing.data && existing.data.id) {
        return { invitation: null, error: new Error('INVITE_ALREADY_PENDING') };
      }

      const { data, error } = await client
        .from('workspace_invitations')
        .insert({
          workspace_id: workspaceId,
          email: normEmail,
          invited_by: user.id,
          status: 'pending'
        })
        .select('id, workspace_id, email, status, created_at')
        .maybeSingle();

      if (error) {
        if (erroChaveDuplicada(error)) {
          return { invitation: null, error: new Error('INVITE_ALREADY_PENDING') };
        }
        return { invitation: null, error };
      }

      return { invitation: data || null, error: null };
    } catch (error) {
      return { invitation: null, error };
    }
  }

  async function listWorkspaceInvitations(workspaceId) {
    try {
      const { client } = await garantirSessaoAtiva();
      if (!workspaceId) return { invitations: [], error: new Error('WORKSPACE_ID_REQUIRED') };

      const { data, error } = await client
        .from('workspace_invitations')
        .select('id, workspace_id, email, status, invited_by, created_at')
        .eq('workspace_id', workspaceId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) return { invitations: [], error };
      return { invitations: Array.isArray(data) ? data : [], error: null };
    } catch (error) {
      return { invitations: [], error };
    }
  }

  async function cancelInvitation(invitationId) {
    try {
      const { client } = await garantirSessaoAtiva();
      if (!invitationId) return { error: new Error('INVITATION_ID_REQUIRED') };

      const { error } = await client
        .from('workspace_invitations')
        .delete()
        .eq('id', invitationId);

      return { error: error || null };
    } catch (error) {
      return { error };
    }
  }

  async function listMyPendingInvitations() {
    try {
      const { client, user } = await garantirSessaoAtiva();
      const myEmail = String(user.email || '').trim().toLowerCase();
      if (!myEmail) return { invitations: [], error: null };

      const joinRes = await client
        .from('workspace_invitations')
        .select('id, workspace_id, email, status, invited_by, created_at, workspaces ( id, name, kind )')
        .eq('status', 'pending')
        .ilike('email', myEmail)
        .order('created_at', { ascending: false });

      if (!joinRes.error && Array.isArray(joinRes.data)) {
        const invitations = joinRes.data.map((row) => {
          const ws = extrairRelacaoUnica(row.workspaces);
          return {
            id: row.id,
            workspace_id: row.workspace_id,
            workspace_name: (ws && ws.name) ? String(ws.name) : '',
            email: row.email,
            status: row.status,
            invited_by: row.invited_by || null,
            created_at: row.created_at || null
          };
        });
        return { invitations, error: null };
      }

      const plainRes = await client
        .from('workspace_invitations')
        .select('id, workspace_id, email, status, invited_by, created_at')
        .eq('status', 'pending')
        .ilike('email', myEmail)
        .order('created_at', { ascending: false });

      if (plainRes.error) return { invitations: [], error: plainRes.error };

      const invitations = (Array.isArray(plainRes.data) ? plainRes.data : []).map((row) => ({
        id: row.id,
        workspace_id: row.workspace_id,
        workspace_name: '',
        email: row.email,
        status: row.status,
        invited_by: row.invited_by || null,
        created_at: row.created_at || null
      }));

      return { invitations, error: null };
    } catch (error) {
      return { invitations: [], error };
    }
  }

  async function acceptInvitation(invitationId) {
    try {
      const { client } = await garantirSessaoAtiva();
      if (!invitationId) return { data: null, error: new Error('INVITATION_ID_REQUIRED') };

      const { data, error } = await client.rpc('accept_workspace_invitation', {
        p_invitation_id: invitationId
      });

      if (error) return { data: null, error };
      return { data: data || null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async function declineInvitation(invitationId) {
    try {
      const { client } = await garantirSessaoAtiva();
      if (!invitationId) return { error: new Error('INVITATION_ID_REQUIRED') };

      const { error } = await client
        .from('workspace_invitations')
        .update({ status: 'declined' })
        .eq('id', invitationId);

      return { error: error || null };
    } catch (error) {
      return { error };
    }
  }

  const CofinWorkspaces = {
    listWorkspaces,
    setActiveWorkspace,
    createWorkspace,
    renameWorkspace,
    deleteWorkspace,
    listMembers,
    removeMember,
    inviteByEmail,
    listWorkspaceInvitations,
    cancelInvitation,
    listMyPendingInvitations,
    acceptInvitation,
    declineInvitation
  };

  globalScope.CofinAuth = CofinAuth;
  globalScope.CofinWorkspaces = CofinWorkspaces;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CofinAuth, CofinWorkspaces };
  }
})(typeof window !== 'undefined' ? window : globalThis);
