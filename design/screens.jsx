// ===== primitives =====
// Kit-local mirrors of the design-system components (same classes as components/*)
const { useState, useEffect, useRef } = React;
const pascal = n => n.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
function Icon({ name, size = 18, style }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !window.lucide) return;
    const node = lucide.icons[pascal(name)]; if (!node) return;
    el.innerHTML = '';
    const svg = lucide.createElement(node);
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('stroke-width', 1.75);
    el.appendChild(svg);
  }, [name, size]);
  return <span ref={ref} aria-hidden="true" style={{ display: 'inline-flex', width: size, height: size, flex: 'none', ...style }} />;
}
const K = [[50,10],[78.28,21.72],[90,50],[78.28,78.28],[50,90],[21.72,78.28],[10,50],[21.72,21.72]];
function WheelMark({ size = 40, bold, outline = '#4A3B2A', gold = '#EBC05A' }) {
  const g = (bold ?? size < 32) ? { ring: 20, rw: 9, sw: 6, kr: 8, hr: 6.5, o: 2, at: 39 } : { ring: 24, rw: 5, sw: 3, kr: 6.5, hr: 6.5, o: 1.5, at: 40 };
  const k = K.map(([x, y]) => [50 + (x - 50) * g.at / 40, 50 + (y - 50) * g.at / 40]);
  const d = [0,1,2,3].map(i => 'M' + k[i].join(' ') + 'L' + k[i+4].join(' ')).join('');
  const L = (c, e) => (<g><circle cx="50" cy="50" r={g.ring} fill="none" stroke={c} strokeWidth={g.rw + e*2} /><path d={d} stroke={c} strokeWidth={g.sw + e*2} />{k.map(([x,y],i) => <circle key={i} cx={x} cy={y} r={g.kr + e} fill={c} />)}<circle cx="50" cy="50" r={g.hr + e} fill={c} /></g>);
  return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">{L(outline, g.o)}{L(gold, 0)}</svg>;
}
function WheelLoader({ size = 40, motion = 'step' }) {
  return <span role="status" className={'mh-wheel mh-wheel--' + motion} style={{ width: size, height: size }}><WheelMark size={size} bold={size < 48} /></span>;
}
function Button({ variant = 'primary', size, icon, iconRight, children, ...r }) {
  return <button type="button" className={['mh-btn', 'mh-btn--' + variant, size && 'mh-btn--' + size].filter(Boolean).join(' ')} {...r}>{icon && <Icon name={icon} />}{children}{iconRight && <Icon name={iconRight} />}</button>;
}
function IconButton({ icon, label, variant = 'ghost', size, ...r }) {
  return <button type="button" aria-label={label} title={label} className={['mh-btn mh-icon-btn', 'mh-btn--' + variant, size && 'mh-btn--' + size].filter(Boolean).join(' ')} {...r}><Icon name={icon} /></button>;
}
const Badge = ({ tone, dot, children }) => <span className={'mh-badge' + (tone ? ' mh-badge--' + tone : '')}>{dot && <span className="mh-badge__dot" />}{children}</span>;
const Tag = ({ selected, onClick, children }) => <span className={'mh-tag' + (onClick ? ' mh-tag--selectable' : '') + (selected ? ' mh-tag--selected' : '')} onClick={onClick}>{children}</span>;
function MatchScore({ value, label }) {
  const on = Math.round(value / 12.5);
  return <span className="mh-score"><span className="mh-score__value">{value}%</span><span className="mh-score__bar">{Array.from({ length: 8 }, (_, i) => <span key={i} className={'mh-score__seg' + (i < on ? ' mh-score__seg--on' : '')} />)}</span>{label && <span className="mh-score__label">{label}</span>}</span>;
}
function Tabs({ items, value, onChange, pill }) {
  return <div role="tablist" className={'mh-tabs' + (pill ? ' mh-tabs--pill' : '')}>{items.map(it => <button key={it.value} role="tab" className="mh-tab" aria-selected={it.value === value} onClick={() => onChange(it.value)}>{it.label}{it.count != null && <span className="mh-tab__count">{it.count}</span>}</button>)}</div>;
}
function Toast({ children, onUndo }) {
  return <div className="mh-toast"><WheelMark size={20} bold outline="#FBF8F1" /><span>{children}</span>{onUndo && <button className="mh-toast__action" onClick={onUndo}>Undo</button>}</div>;
}
Object.assign(window, { Icon, WheelMark, WheelLoader, Button, IconButton, Badge, Tag, MatchScore, Tabs, Toast });

// ===== TopNav =====
function TopNav({ screen, go, signOut }) {
  const nav = [['tailor', 'Tailor'], ['matches', 'Matches'], ['resumes', 'Resumes']];
  return (
    <header style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 40, padding: '0 clamp(24px, 6vw, 96px)', height: 72, background: 'var(--surface-2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><WheelMark size={26} /><span style={{ font: '700 17px/1 var(--font-sans)', letterSpacing: '-0.02em' }}>Mahoraga</span></div>
      <nav style={{ display: 'flex', gap: 28, alignSelf: 'stretch' }}>
        {nav.map(([id, label], i) => {
          const on = screen === id;
          return <button key={id} onClick={() => go(id)} style={{ display: 'flex', alignItems: 'center', gap: 8, border: 0, borderBottom: '2px solid ' + (on ? 'var(--gold-500)' : 'transparent'), background: 'none', padding: '2px 0 0', font: (on ? 600 : 500) + ' 15px/1 var(--font-sans)', color: on ? 'var(--fg-1)' : 'var(--fg-2)', cursor: 'pointer' }}><span style={{ font: 'var(--text-mono)', fontSize: 12, color: on ? 'var(--fg-accent)' : 'var(--fg-3)' }}>0{i + 1}</span>{label}</button>;
        })}
      </nav>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>Sam Kariuki</span>
        <span style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--gold-200)', border: '1.5px solid var(--outline)', display: 'grid', placeItems: 'center', font: '600 13px/1 var(--font-sans)' }}>SK</span>
        <IconButton icon="log-out" label="Sign out" size="sm" onClick={signOut} />
      </div>
    </header>
  );
}
window.TopNav = TopNav;

// ===== LoginVariants =====
function useLogin(onSignIn) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(null);
  const signup = mode === 'signup';
  const finish = how => { setBusy(how); setTimeout(() => onSignIn(), 1400); };
  const submit = e => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address.');
    if (pw.length < 8) return setErr('Password must be at least 8 characters.');
    setErr(null); finish('email');
  };
  const toggle = () => { setMode(signup ? 'signin' : 'signup'); setErr(null); };
  const status = busy === 'google' ? 'Connecting to Google…' : signup ? 'Creating your account…' : 'Signing you in…';
  return { signup, email, setEmail, pw, setPw, err, busy, finish, submit, toggle, status };
}

const linkBtn = { border: 0, background: 'none', padding: 0, font: '600 14px/20px var(--font-sans)', color: 'var(--gold-700)', cursor: 'pointer' };
const G = 'https://developers.google.com/identity/images/g-logo.png';

function LoginForm({ s, align = 'center' }) {
  const { signup, email, setEmail, pw, setPw, err, finish, submit, toggle } = s;
  return (
    <form onSubmit={submit} noValidate style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 20 }}>
      <button type="button" className="mh-btn mh-btn--secondary mh-btn--lg mh-btn--block" onClick={() => finish('google')}>
        <img src={G} width="18" height="18" alt="" />Continue with Google
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, font: 'var(--text-caption)', letterSpacing: 'var(--tracking-caption)', textTransform: 'uppercase', color: 'var(--fg-3)' }}>
        <span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />or<span style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
      </div>
      <label className="mh-field"><span className="mh-label">Email</span><input className="mh-input" type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={err && err.includes('email') ? true : undefined} /></label>
      <label className="mh-field">
        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span className="mh-label">Password</span>{!signup && <button type="button" style={linkBtn}>Forgot password?</button>}</span>
        <input className="mh-input" type="password" placeholder={signup ? 'At least 8 characters' : ''} value={pw} onChange={e => setPw(e.target.value)} aria-invalid={err && err.includes('Password') ? true : undefined} />
      </label>
      {err && <span className="mh-error" role="alert">{err}</span>}
      <button type="submit" className="mh-btn mh-btn--primary mh-btn--lg mh-btn--block">{signup ? 'Create account' : 'Sign in'}</button>
      <p style={{ margin: 0, font: 'var(--text-small)', color: 'var(--fg-2)', textAlign: align }}>
        {signup ? 'Already have an account? ' : 'New to Mahoraga? '}<button type="button" style={linkBtn} onClick={toggle}>{signup ? 'Sign in' : 'Create an account'}</button>
      </p>
    </form>
  );
}

function Busy({ s }) {
  return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}><WheelLoader size={64} /><span style={{ font: 'var(--text-mono)', color: 'var(--fg-2)', whiteSpace: 'nowrap' }}>{s.status}</span></div>;
}

/* B — centered column, wheel as a faint watermark */
function LoginCentered({ onSignIn }) {
  const s = useLogin(onSignIn);
  return (
    <div style={{ position: 'relative', minHeight: '100%', background: 'var(--bg-page)', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 24px' }}>
      <span className="mh-wheel mh-wheel--step" style={{ position: 'absolute', left: '50%', top: '50%', width: 1100, height: 1100, marginLeft: -550, marginTop: -550, opacity: 0.035, animationDuration: '19.2s', pointerEvents: 'none' }}><WheelMark size={1100} /></span>
      <div style={{ position: 'relative', flex: 1, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 36, padding: '24px 0' }}>
        <WheelMark size={44} />
        {s.busy ? <Busy s={s} /> : <>
          <header style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 style={{ margin: 0, font: 'var(--text-h2)', letterSpacing: 'var(--tracking-heading)' }}>{s.signup ? 'Create your account' : 'Welcome back'}</h1>
            <p style={{ margin: 0, font: 'var(--text-body)', color: 'var(--fg-2)' }}>One resume, adapted to every role.</p>
          </header>
          <LoginForm s={s} />
        </>}
      </div>
      <p style={{ position: 'relative', margin: 0, font: '400 12px/18px var(--font-sans)', color: 'var(--fg-3)' }}>By continuing you agree to the Terms and Privacy Policy.</p>
    </div>
  );
}

/* C — left-aligned, generous whitespace, wheel cropped off the right edge */
function LoginEdge({ onSignIn }) {
  const s = useLogin(onSignIn);
  return (
    <div style={{ position: 'relative', minHeight: '100%', background: 'var(--surface-2)', overflow: 'hidden', display: 'flex', flexDirection: 'column', padding: '32px clamp(24px, 8vw, 120px)' }}>
      <span className="mh-wheel mh-wheel--step" style={{ position: 'absolute', right: -400, top: '50%', width: 760, height: 760, marginTop: -380, opacity: 0.3, animationDuration: '19.2s', pointerEvents: 'none' }}><WheelMark size={760} /></span>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}><WheelMark size={26} /><span style={{ font: '700 17px/1 var(--font-sans)', letterSpacing: '-0.02em' }}>Mahoraga</span></div>
      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center', padding: '48px 0' }}>
        {s.busy ? <Busy s={s} /> : (
          <div style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 32 }}>
            <header style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span style={{ font: 'var(--text-mono)', color: 'var(--fg-accent)' }}>{s.signup ? '01 / create account' : '01 / sign in'}</span>
              <h1 style={{ margin: 0, font: 'var(--text-h1)', letterSpacing: 'var(--tracking-display)', textWrap: 'balance' }}>{s.signup ? 'Start adapting.' : 'Welcome back.'}</h1>
            </header>
            <LoginForm s={s} align="left" />
          </div>
        )}
      </div>
      <p style={{ position: 'relative', margin: 0, font: '400 12px/18px var(--font-sans)', color: 'var(--fg-3)' }}>By continuing you agree to the Terms and Privacy Policy.</p>
    </div>
  );
}
Object.assign(window, { LoginCentered, LoginEdge });

// ===== TailorScreen =====
const JD = 'Linear is looking for a Senior Product Designer to own the end-to-end experience of our issue tracking workflows. You will partner with engineering to ship polished, keyboard-first interfaces, contribute to our design system, and use data to validate decisions...';
const BULLETS = [
  { before: 'Redesigned the onboarding flow for a B2B analytics product.', after: 'Led end-to-end redesign of B2B onboarding, shipping a keyboard-first setup flow that lifted 30-day activation from 41% to 58%.', kw: ['end-to-end', 'keyboard-first'] },
  { before: 'Worked on the company design system.', after: 'Contributed 40+ components to the design system and partnered with engineering to cut UI build time by a third.', kw: ['design system', 'partnered with engineering'] },
  { before: 'Ran user interviews and usability tests.', after: 'Used interview and product analytics data to validate roadmap decisions across three workflow launches.', kw: ['data to validate'] },
];
const STEPS = ['Reading the job description', 'Extracting 17 keywords', 'Mapping your experience', 'Rewriting bullets', 'Checking tone', 'Scoring the match', 'Formatting', 'Done'];

function TailorScreen({ toast }) {
  const [phase, setPhase] = useState('input');
  const [step, setStep] = useState(0);
  const [view, setView] = useState('tailored');
  useEffect(() => {
    if (phase !== 'working') return;
    if (step >= 7) { const t = setTimeout(() => setPhase('done'), 300); return () => clearTimeout(t); }
    const t = setTimeout(() => setStep(s => s + 1), 400);
    return () => clearTimeout(t);
  }, [phase, step]);
  const start = () => { setStep(0); setPhase('working'); };

  if (phase === 'input') return (
    <div style={{ maxWidth: 1040, display: 'flex', flexDirection: 'column', gap: 32 }}>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ margin: 0, font: 'var(--text-h1)', letterSpacing: 'var(--tracking-display)' }}>Tailor your resume</h1>
        <p style={{ margin: 0, font: 'var(--text-body-lg)', color: 'var(--fg-2)' }}>Paste a job description. Mahoraga adapts your resume to it.</p>
      </header>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 24 }}>
        <label className="mh-field"><span className="mh-label">Job description</span><textarea className="mh-textarea" rows={11} defaultValue={JD} /><span className="mh-hint">Paste the full posting, including requirements.</span></label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <span className="mh-label">Base resume</span>
          <div className="mh-card mh-card--selected" style={{ padding: 18, display: 'flex', gap: 14, alignItems: 'center' }}>
            <Icon name="file-text" size={22} /><div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ font: 'var(--text-label)' }}>Sam Kariuki — Product Design.pdf</span><span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>2 pages · updated Oct 12</span></div><Badge tone="outline">Base</Badge>
          </div>
          <div className="mh-card mh-card--surface" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="mh-choice"><input type="checkbox" className="mh-check" defaultChecked />Keep my original voice</label>
            <label className="mh-choice"><input type="checkbox" className="mh-check" defaultChecked />Add metrics where missing</label>
            <label className="mh-choice"><input type="checkbox" className="mh-check" />Rewrite summary</label>
          </div>
          <Button size="lg" icon="wand-sparkles" onClick={start} style={{ alignSelf: 'flex-start' }}>Tailor resume</Button>
        </div>
      </div>
    </div>
  );

  if (phase === 'working') return (
    <div style={{ height: '100%', display: 'grid', placeItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
        <WheelLoader size={88} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <span style={{ font: 'var(--text-h3)' }}>Adapting to Linear</span>
          <span style={{ font: 'var(--text-mono)', color: 'var(--fg-2)', whiteSpace: 'nowrap' }}>{STEPS[step]} · {step + 1}/8</span>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ maxWidth: 1040, display: 'flex', flexDirection: 'column', gap: 28 }}>
      <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}><Badge tone="gold">Tailored</Badge><Badge tone="outline">v3</Badge></div>
          <h1 style={{ margin: 0, font: 'var(--text-h1)', letterSpacing: 'var(--tracking-display)' }}>Senior Product Designer, Linear</h1>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="ghost" icon="rotate-ccw" onClick={() => setPhase('input')}>Start over</Button>
          <Button variant="secondary" icon="download">Export PDF</Button>
          <Button icon="send" onClick={() => toast('Resume adapted for Linear. Saved as v3.')}>Save version</Button>
        </div>
      </header>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
        <section className="mh-card" style={{ padding: 0, flex: '1 1 520px', minWidth: 0 }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Tabs pill value={view} onChange={setView} items={[{ value: 'tailored', label: 'Tailored' }, { value: 'diff', label: 'Changes' }, { value: 'original', label: 'Original' }]} />
            <span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>Experience · Northwind Analytics</span>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 8 }}>
            {BULLETS.map((b, i) => (
              <li key={i} style={{ display: 'flex', gap: 12, padding: '14px 12px', borderRadius: 10, alignItems: 'flex-start' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--outline)', marginTop: 10, flex: 'none' }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, font: 'var(--text-body)' }}>
                  {view === 'diff' && <span style={{ color: 'var(--fg-3)', textDecoration: 'line-through' }}>{b.before}</span>}
                  <span>{view === 'original' ? b.before : highlight(b.after, b.kw)}</span>
                </div>
                {view !== 'original' && <IconButton icon="copy" label="Copy bullet" size="sm" onClick={() => toast('Bullet copied.')} />}
              </li>
            ))}
          </ul>
        </section>
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: '1 1 280px', maxWidth: 360 }}>
          <div className="mh-card mh-card--raised" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span style={{ font: 'var(--text-caption)', letterSpacing: 'var(--tracking-caption)', textTransform: 'uppercase', color: 'var(--fg-2)' }}>Match</span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}><span style={{ font: '600 40px/1 var(--font-mono)' }}>92%</span><span style={{ font: 'var(--text-small)', color: 'var(--success-fg)', fontWeight: 600 }}>+31 from original</span></div>
            <MatchScore value={92} />
          </div>
          <div className="mh-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={{ font: 'var(--text-label)' }}>Keywords · 14 of 17</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['end-to-end', 'keyboard-first', 'design system', 'engineering', 'data', 'workflows', 'polished'].map(k => <Tag key={k} selected>{k}</Tag>)}
              {['Figma', 'prototyping', 'B2B SaaS'].map(k => <Tag key={k}>{k}</Tag>)}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
function highlight(text, kws) {
  const re = new RegExp('(' + kws.map(k => k.replace(/[-]/g, '\\-')).join('|') + ')', 'g');
  return text.split(re).map((p, i) => kws.includes(p) ? <mark key={i} style={{ background: 'var(--gold-200)', color: 'var(--fg-1)', borderRadius: 4, padding: '0 3px' }}>{p}</mark> : p);
}
window.TailorScreen = TailorScreen;

// ===== MatchesScreen =====
const JOBS = [
  { id: 1, co: 'Linear', title: 'Senior Product Designer', loc: 'Remote · EU', pay: '€95–120k', score: 92, posted: '2d', tags: ['Design systems', 'B2B'] },
  { id: 2, co: 'Figma', title: 'Product Designer, Editor', loc: 'London · Hybrid', pay: '£85–105k', score: 84, posted: '5h', tags: ['Prototyping', 'Collaboration'] },
  { id: 3, co: 'Pitch', title: 'Staff Designer', loc: 'Berlin', pay: '€110–130k', score: 77, posted: '1w', tags: ['Presentations'] },
  { id: 4, co: 'Monzo', title: 'Senior Product Designer, Borrowing', loc: 'Remote · UK', pay: '£80–95k', score: 63, posted: '3d', tags: ['Fintech', 'Mobile'] },
];
function MatchesScreen({ go, toast }) {
  const [tab, setTab] = useState('all');
  const [filters, setFilters] = useState(['Remote']);
  const [sel, setSel] = useState(1);
  const [saved, setSaved] = useState([2]);
  const toggle = f => setFilters(x => x.includes(f) ? x.filter(y => y !== f) : [...x, f]);
  const list = tab === 'saved' ? JOBS.filter(j => saved.includes(j.id)) : JOBS;
  const job = JOBS.find(j => j.id === sel);
  return (
    <div style={{ maxWidth: 1080, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h1 style={{ margin: 0, font: 'var(--text-h1)', letterSpacing: 'var(--tracking-display)' }}>Matching jobs</h1>
        <p style={{ margin: 0, font: 'var(--text-body-lg)', color: 'var(--fg-2)' }}>Ranked by how closely each role fits your base resume.</p>
      </header>
      <Tabs value={tab} onChange={setTab} items={[{ value: 'all', label: 'All matches', count: 24 }, { value: 'saved', label: 'Saved', count: saved.length }, { value: 'applied', label: 'Applied' }]} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{['Remote', 'Hybrid', 'Senior', 'Staff', '€90k+'].map(f => <Tag key={f} selected={filters.includes(f)} onClick={() => toggle(f)}>{f}</Tag>)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {list.map(j => (
            <div key={j.id} onClick={() => setSel(j.id)} className={'mh-card mh-card--interactive' + (sel === j.id ? ' mh-card--selected' : '')} style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>{j.co} · {j.posted}</span><span style={{ font: 'var(--text-h3)' }}>{j.title}</span></div>
                <IconButton icon={saved.includes(j.id) ? 'bookmark-check' : 'bookmark'} label="Save" size="sm" onClick={e => { e.stopPropagation(); setSaved(s => s.includes(j.id) ? s.filter(x => x !== j.id) : [...s, j.id]); }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}><span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>{j.loc} · {j.pay}</span><MatchScore value={j.score} /></div>
            </div>
          ))}
          {list.length === 0 && <div className="mh-card mh-card--surface" style={{ font: 'var(--text-body)', color: 'var(--fg-2)' }}>Nothing saved yet.</div>}
        </div>
        {job && (
          <div className="mh-card mh-card--raised" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18, position: 'sticky', top: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>{job.co} · {job.loc}</span><h2 style={{ margin: 0, font: 'var(--text-h2)', letterSpacing: 'var(--tracking-heading)' }}>{job.title}</h2></div>
            <MatchScore value={job.score} label="match with base resume" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ font: 'var(--text-caption)', letterSpacing: 'var(--tracking-caption)', textTransform: 'uppercase', color: 'var(--fg-2)' }}>Why it fits</span>
              <ul style={{ margin: 0, paddingLeft: 18, font: 'var(--text-body)', display: 'flex', flexDirection: 'column', gap: 4 }}><li>6 years in product design, role asks for 5+</li><li>Design-system work matches a core requirement</li><li>Missing: keyboard-first or developer tools experience</li></ul>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{job.tags.map(t => <Badge key={t}>{t}</Badge>)}</div>
            <div style={{ display: 'flex', gap: 10 }}><Button icon="wand-sparkles" onClick={() => go('tailor')}>Tailor for this role</Button><Button variant="secondary" iconRight="arrow-up-right" onClick={() => toast('Opened posting in a new tab.')}>View posting</Button></div>
          </div>
        )}
      </div>
    </div>
  );
}
window.MatchesScreen = MatchesScreen;

// ===== ResumesScreen =====
const VERSIONS = [
  { name: 'Base resume', role: 'Product Design', date: 'Oct 12', score: null, base: true },
  { name: 'Linear', role: 'Senior Product Designer', date: 'Today', score: 92 },
  { name: 'Figma', role: 'Product Designer, Editor', date: 'Oct 20', score: 86 },
  { name: 'Monzo', role: 'Senior Product Designer, Borrowing', date: 'Oct 18', score: 79 },
];
function ResumesScreen({ toast }) {
  const [rows, setRows] = useState(VERSIONS);
  const [confirm, setConfirm] = useState(null);
  return (
    <div style={{ maxWidth: 920, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}><h1 style={{ margin: 0, font: 'var(--text-h1)', letterSpacing: 'var(--tracking-display)' }}>Resumes</h1><p style={{ margin: 0, font: 'var(--text-body-lg)', color: 'var(--fg-2)' }}>One base resume, one adapted version per role.</p></div>
        <Button variant="secondary" icon="upload">Upload new base</Button>
      </header>
      <div className="mh-card" style={{ padding: 0 }}>
        {rows.map((r, i) => (
          <div key={r.name} style={{ display: 'grid', gridTemplateColumns: '24px minmax(160px,1fr) auto 56px 32px', gap: 16, alignItems: 'center', padding: '16px 20px', borderTop: i ? '1px solid var(--border-subtle)' : 0 }}>
            <Icon name={r.base ? 'file-text' : 'file-check'} size={20} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}><span style={{ font: 'var(--text-label)' }}>{r.name} {r.base && <Badge tone="outline">Base</Badge>}</span><span style={{ font: 'var(--text-small)', color: 'var(--fg-2)' }}>{r.role}</span></div>
            {r.score ? <MatchScore value={r.score} /> : <span style={{ font: 'var(--text-small)', color: 'var(--fg-3)' }}>—</span>}
            <span style={{ font: 'var(--text-mono)', color: 'var(--fg-2)' }}>{r.date}</span>
            {!r.base ? <IconButton icon="trash-2" label="Delete" size="sm" onClick={() => setConfirm(r)} /> : <span />}
          </div>
        ))}
      </div>
      {confirm && (
        <div className="mh-scrim" onClick={() => setConfirm(null)}>
          <div className="mh-dialog" onClick={e => e.stopPropagation()}>
            <h2 className="mh-dialog__title">Delete the {confirm.name} version?</h2>
            <p className="mh-dialog__body">Your base resume stays as it is. You can tailor a new version for this role at any time.</p>
            <div className="mh-dialog__actions"><Button variant="ghost" onClick={() => setConfirm(null)}>Keep it</Button><Button variant="danger" onClick={() => { setRows(rs => rs.filter(x => x !== confirm)); setConfirm(null); toast('Version deleted.'); }}>Delete</Button></div>
          </div>
        </div>
      )}
    </div>
  );
}
window.ResumesScreen = ResumesScreen;

// ===== App =====
function App() {
  const [screen, setScreen] = React.useState(localStorage.getItem('mh-kit-screen') || 'tailor');
  const [msg, setMsg] = React.useState(null);
  const go = s => { setScreen(s); localStorage.setItem('mh-kit-screen', s); };
  const toast = m => { setMsg(m); clearTimeout(window.__t); window.__t = setTimeout(() => setMsg(null), 2800); };
  const [authed, setAuthed] = React.useState(localStorage.getItem('mh-kit-authed') === '1');
  const signIn = () => { localStorage.setItem('mh-kit-authed', '1'); setAuthed(true); };
  const signOut = () => { localStorage.removeItem('mh-kit-authed'); setAuthed(false); };
  if (!authed) return <LoginEdge onSignIn={signIn} />;
  const S = { tailor: TailorScreen, matches: MatchesScreen, resumes: ResumesScreen }[screen];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--surface-2)' }}>
      <TopNav screen={screen} go={go} signOut={signOut} />
      <main style={{ flex: 1, overflow: 'auto', padding: '32px clamp(24px, 6vw, 96px) 64px' }}><div style={{ maxWidth: 1040 }}><S key={screen} go={go} toast={toast} /></div></main>
      {msg && <div style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)' }}><Toast onUndo={() => setMsg(null)}>{msg}</Toast></div>}
    </div>
  );
}
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
