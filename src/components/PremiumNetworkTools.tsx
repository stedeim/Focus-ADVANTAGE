import { useEffect, useState, type FormEvent } from 'react';
import { createFocusId } from '../lib/focusSession';
import { premiumAction } from '../services/premiumTools';
import { ToolLabel, toolField, toolLink, toolPanel } from './PremiumPersonalTools';

type Turn = { role: 'user' | 'assistant'; content: string };
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Try again shortly.';

export function PremiumCoach({ userId }: { userId: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !prompt.trim()) return;
    const question: Turn = { role: 'user', content: prompt.trim() };
    setBusy(true);
    setError('');
    try {
      const messages = [...turns.slice(-4), question].map(turn => ({ ...turn, content: turn.content.slice(0, 1000) }));
      const { reply } = await premiumAction<{ reply: string }>(userId, 'coach', { messages });
      setTurns(current => [...current, question, { role: 'assistant', content: reply }]);
      setPrompt('');
    } catch (issue) { setError(errorMessage(issue)); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <p className="text-sm text-white/70">Ask for help planning a focus block or getting back on track. Your messages and recent replies are sent to OpenAI. Your mission, notes, and session history are only shared if you type them here.</p>
    {turns.length > 0 && <ol aria-label="Coach conversation" className="space-y-3">
      {turns.map((turn, index) => <li key={index} className={`${toolPanel} whitespace-pre-wrap break-words text-sm`}>
        <span className="mb-2 block font-semibold text-gold">{turn.role === 'user' ? 'You' : 'Coach'}</span>{turn.content}
      </li>)}
    </ol>}
    <form onSubmit={send} className={`${toolPanel} space-y-3`}>
      <ToolLabel label="What would you like help with?"><textarea className={toolField} rows={3} required maxLength={1000} value={prompt} disabled={busy} onChange={event => setPrompt(event.target.value)} /></ToolLabel>
      <div className="flex flex-wrap gap-2">
        <button className="gold-button" disabled={busy || !prompt.trim()}>{busy ? 'Getting a reply…' : 'Ask the coach'}</button>
        {turns.length > 0 && <button type="button" className={toolLink} disabled={busy} onClick={() => { setTurns([]); setPrompt(''); setError(''); }}>New conversation</button>}
      </div>
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
      <p className="text-xs text-white/65">Up to 10 coach requests a day.</p>
    </form>
  </div>;
}

type Circle = { name: string; owner: boolean; inviteCode: string | null };
type CheckIn = { id: string; text: string; time: string; alias: string; mine: boolean; removable: boolean };
type CircleData = { circle: Circle | null; posts: CheckIn[] };

export function PremiumCircle({ userId }: { userId: string }) {
  const [data, setData] = useState<CircleData | null>(null);
  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [alias, setAlias] = useState('');
  const [details, setDetails] = useState('');
  const [draft, setDraft] = useState('');
  const [postId, setPostId] = useState('');
  const [confirmExit, setConfirmExit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setBusy(true);
    void premiumAction<CircleData>(userId, 'circle_read')
      .then(result => { if (current) setData(result); })
      .catch(issue => { if (current) setError(errorMessage(issue)); })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [userId]);

  async function act(action: string, fields?: Record<string, unknown>, success?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action !== 'circle_read') {
        await premiumAction(userId, action, fields);
        if (action === 'circle_post') { setDraft(''); setPostId(''); }
        setConfirmExit(false);
        if (success) setNotice(success);
      }
      setData(await premiumAction<CircleData>(userId, 'circle_read'));
    } catch (issue) { setError(errorMessage(issue)); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <p className="text-sm text-white/70">Share focus check-ins in one private circle with other Premium members.</p>
    {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    {notice && <p role="status" className="text-sm text-white/80">{notice}</p>}
    {!data && <button className={toolLink} disabled={busy} onClick={() => void act('circle_read')}>{busy ? 'Loading circle…' : 'Try again'}</button>}
    {data && !data.circle && <form className={`${toolPanel} space-y-4`} onSubmit={event => {
      event.preventDefault();
      void act(`circle_${mode}`, mode === 'create' ? { alias, name: details } : { alias, code: details });
    }}>
      <ToolLabel label="Action"><select className={toolField} value={mode} onChange={event => { setMode(event.target.value as 'join' | 'create'); setDetails(''); }}>
        <option value="join">Join by invitation</option><option value="create">Create a circle</option>
      </select></ToolLabel>
      <ToolLabel label="Your display name"><input className={toolField} required maxLength={32} value={alias} onChange={event => setAlias(event.target.value)} /></ToolLabel>
      <ToolLabel label={mode === 'join' ? 'Invitation code' : 'Circle name'}><input className={toolField} required maxLength={mode === 'join' ? 36 : 60} value={details} onChange={event => setDetails(event.target.value)} /></ToolLabel>
      <p className="text-xs text-white/65">Your display name is shared with your circle. OpenAI screens names for harmful content.</p>
      <button className="gold-button" disabled={busy}>{mode === 'join' ? 'Join circle' : 'Create circle'}</button>
    </form>}
    {data?.circle && <>
      <div className={toolPanel}>
        <h3 className="text-lg font-semibold">{data.circle.name}</h3>
        {data.circle.inviteCode && <div className="mt-2 space-y-2">
          <p className="text-sm text-white/65">Share this invitation privately.</p>
          <p className="break-all font-mono text-sm">{data.circle.inviteCode}</p>
          <button className={toolLink} disabled={busy} onClick={() => void act('circle_rotate', {}, 'Invitation replaced.')}>Replace invitation</button>
        </div>}
      </div>
      <form className={`${toolPanel} space-y-3`} onSubmit={event => {
        event.preventDefault();
        const id = postId || createFocusId();
        setPostId(id);
        void act('circle_post', { id, text: draft }, 'Check-in shared.');
      }}>
        <ToolLabel label="Your focus check-in"><textarea className={toolField} required maxLength={400} rows={2} value={draft} disabled={busy} onChange={event => { setDraft(event.target.value); setPostId(''); }} /></ToolLabel>
        <p className="text-xs text-white/65">Your circle sees approved check-ins. OpenAI screens text for harmful content.</p>
        <button className="gold-button" disabled={busy || !draft.trim()}>Share check-in</button>
      </form>
      <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Recent check-ins</h3><button className={toolLink} disabled={busy} onClick={() => void act('circle_read')}>Refresh</button></div>
      {!data.posts.length && <p className="text-sm text-white/65">Share the first check-in when you’re ready.</p>}
      <ol className="space-y-3">{data.posts.map(post => <li className={toolPanel} key={post.id}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">{post.alias}</span><time className="text-xs text-white/65" dateTime={post.time}>{new Date(post.time).toLocaleString()}</time></div>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm">{post.text}</p>
        <div className="flex flex-wrap gap-1">
          {post.removable && <button className={toolLink} disabled={busy} onClick={() => void act('circle_remove_post', { id: post.id }, 'Check-in removed.')}>Remove</button>}
          {!post.mine && <>
            <button className={toolLink} disabled={busy} onClick={() => void act('circle_report', { id: post.id }, 'Check-in reported.')}>Report</button>
            <button className={toolLink} disabled={busy} onClick={() => void act('circle_block', { id: post.id }, 'Member blocked.')}>Block member</button>
          </>}
        </div>
      </li>)}</ol>
      {import.meta.env.VITE_SUPPORT_EMAIL && <a className={toolLink} href={`mailto:${import.meta.env.VITE_SUPPORT_EMAIL}`}>Circle support</a>}
      {confirmExit ? <div className={toolPanel}>
        <p className="text-sm">{data.circle.owner ? 'Closing removes the shared circle and all check-ins.' : 'Leaving removes your check-ins from the shared circle.'}</p>
        <button className={toolLink} disabled={busy} onClick={() => void act(data.circle?.owner ? 'circle_close' : 'circle_leave', { confirmed: true })}>Confirm {data.circle.owner ? 'closure' : 'departure'}</button>
        <button className={toolLink} type="button" onClick={() => setConfirmExit(false)}>Cancel</button>
      </div> : <button className={toolLink} disabled={busy} onClick={() => setConfirmExit(true)}>{data.circle.owner ? 'Close circle' : 'Leave circle'}</button>}
    </>}
  </div>;
}
