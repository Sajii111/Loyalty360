import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDownLeft, Cake, Check, Copy, Gift, MessageCircle, QrCode, RefreshCw, RotateCw, Share2, Store, Ticket, UsersRound } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, newRequestId } from '../../lib/api';
import { scrollToElement } from '../../lib/smoothScroll';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../lib/auth';
import { date, num, rupees } from '../../lib/format';
import LoyaltyCard from '../../components/LoyaltyCard';
import { Badge, Button, Empty, ErrorNote, Modal, Points, Skeleton, Switch, cx, useToast } from '../../components/ui';
import { PortalSheet } from './PortalShell';
import { TierBadge, TierProgress } from '../../components/tiers';
import { TIER_NAMES } from '../../lib/tiers';
import { formatCardCode, qrValue } from '../../lib/cards';
import { formatBirthday } from '../../lib/birthday';
import BirthdayEditor from '../../components/BirthdayEditor';

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Colombo' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const dayLabel = (d) => {
  const day = new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
  const yesterday = new Date(Date.now() - 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
  if (day === today) return 'Today';
  if (day === yesterday) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-LK', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Colombo' });
};
const time = (d) => new Date(d).toLocaleTimeString('en-LK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Colombo' });

export default function Wallet() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/portal/me');
  const [params, setParams] = useSearchParams();
  const [flipped, setFlipped] = useState(false);
  const [redeeming, setRedeeming] = useState(null);
  const reduce = useReducedMotion();

  const memberships = data?.memberships || [];
  const active = memberships.find((m) => m.business._id === params.get('shop')) || memberships[0];
  const totalPoints = memberships.reduce((a, m) => a + m.account.availablePoints, 0);
  const firstName = (data?.profile?.name || user.name).split(' ')[0];

  const choose = (id) => {
    setFlipped(false);
    setParams(id === memberships[0]?.business._id ? {} : { shop: id }, { replace: true });
  };

  const balance = active?.account.availablePoints ?? 0;
  const next = active?.rewards.find((r) => r.requiredPoints > balance);
  const ready = active?.rewards.filter((r) => r.requiredPoints <= balance).length ?? 0;

  return (
    <>
      {/* On the dark frame: who you are, what you have, and the card itself */}
      <section className="relative text-white" aria-label="Your card">
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-5 pb-20 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,470px)] lg:gap-16 lg:px-12 lg:pb-28 lg:pt-14">
          <div className="min-w-0">
            <p className="text-white/55">{greeting()},</p>
            <h1 className="mt-1 text-balance font-display text-[52px] font-bold leading-[0.95] tracking-[-0.035em] sm:text-[76px]">{firstName}</h1>
            {data ? (
              <p className="mt-5 text-[17px] text-white/70">
                {memberships.length === 0 ? (
                  'No shop cards yet.'
                ) : (
                  <>
                    <span className="font-semibold text-saffron-500 tabular">{num(totalPoints)}</span> points across {memberships.length}{' '}
                    {memberships.length === 1 ? 'shop' : 'shops'}
                    {ready > 0 && (
                      <>
                        {' '}· <span className="font-semibold text-white">{ready} {ready === 1 ? 'reward' : 'rewards'} ready</span> at {active.business.name}
                      </>
                    )}
                  </>
                )}
              </p>
            ) : (
              <div className="mt-6 h-6 w-56 rounded-md bg-white/10" />
            )}

            {active?.tier && (
              <div className="mt-6 flex max-w-md items-center gap-3">
                <TierBadge tier={active.tier} />
                <span className="text-sm text-white/65">
                  {active.tier.next ? (
                    <>
                      Earn <span className="font-semibold text-white tabular">{num(active.tier.toNext)}</span> more points to reach {TIER_NAMES[active.tier.next]}
                    </>
                  ) : (
                    'The top tier at this shop'
                  )}
                </span>
              </div>
            )}

            {active && next && (
              <div className="mt-6 max-w-md">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="text-white/60">
                    Next: <span className="font-semibold text-white">{next.name}</span>
                  </span>
                  <span className="shrink-0 text-white/60 tabular">
                    <span className="font-semibold text-saffron-500">{num(next.requiredPoints - balance)}</span> to go
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={next.requiredPoints} aria-valuenow={balance} aria-label={`Points towards ${next.name}`}>
                  <div className="h-full origin-left rounded-full bg-saffron-500 transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]" style={{ transform: `scaleX(${Math.max(0.02, balance / next.requiredPoints)})` }} />
                </div>
              </div>
            )}

            {memberships.length > 1 && (
              <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Choose a shop card">
                {memberships.map((m) => {
                  const on = m.business._id === active?.business._id;
                  const waiting = m.redemptions.some((r) => r.source === 'portal' && !r.collectedAt);
                  return (
                    <button
                      key={m.business._id}
                      onClick={() => choose(m.business._id)}
                      aria-pressed={on}
                      className={cx(
                        'relative inline-flex h-11 items-center gap-2.5 rounded-full pl-4 pr-3 text-sm font-semibold transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[.97]',
                        on ? 'bg-white text-forest-950' : 'bg-white/[.06] text-white/80 ring-1 ring-inset ring-white/10 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <span className="max-w-[16ch] truncate">{m.business.name}</span>
                      <span className={cx('rounded-full px-2 py-0.5 text-xs tabular', on ? 'bg-[#FDF0D5] text-[#8A5A07]' : 'bg-white/10 text-saffron-500')}>
                        {num(m.account.availablePoints)}
                      </span>
                      {waiting && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-saffron-500 ring-2 ring-frame" title="A reward is waiting to be collected" />}
                    </button>
                  );
                })}
              </div>
            )}

            {active && (
              <div className="mt-8 flex flex-wrap gap-2">
                <Button variant="gold" size="lg" icon={Gift} onClick={() => scrollToElement(document.getElementById('rewards'), -32)}>
                  See rewards
                </Button>
                <Button variant="glass" size="lg" icon={flipped ? RotateCw : QrCode} onClick={() => setFlipped((f) => !f)} aria-pressed={flipped}>
                  {flipped ? 'Show balance' : 'Show my card QR'}
                </Button>
              </div>
            )}
          </div>

          <div className="relative mx-auto w-full max-w-[470px]">
            <div className="wallet-glow pointer-events-none absolute -inset-20" aria-hidden="true" />
            {/* a soft shadow on the "floor" under the card */}
            <div className="absolute -bottom-10 left-[12%] right-[12%] h-10 rounded-[50%] bg-black/45 blur-2xl" aria-hidden="true" />
            {!data ? (
              <Skeleton className="aspect-[1.586] w-full rounded-[22px] bg-white/10" />
            ) : active ? (
              <motion.div
                key={active.business._id}
                initial={reduce ? false : { opacity: 0, y: 24, rotateX: 10 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformPerspective: 1100 }}
              >
                <LoyaltyCard
                  businessName={active.business.name}
                  category={active.business.category}
                  memberName={data.profile?.name || user.name}
                  points={active.account.availablePoints}
                  memberSince={date(active.account.createdAt)}
                  tier={active.tier?.key}
                  size="max-w-[470px]"
                  flipped={flipped}
                  back={() => <CardBack m={active} profile={data.profile} />}
                />
              </motion.div>
            ) : (
              <div className="grid aspect-[1.586] w-full place-items-center rounded-[22px] border border-dashed border-white/20 p-8 text-center text-white/70">
                <p>
                  <Store className="mx-auto mb-3 size-6" aria-hidden="true" />
                  Give the shop the email you use here, and their card appears in your wallet.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <PortalSheet className="-mt-8 sm:-mt-10">
        <ErrorNote error={error} onRetry={reload} />
        {!data ? (
          <div className="space-y-4">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : !active ? (
          <Empty icon={Store} title="Your wallet is empty" text="Shops on Loyalty360 add you with your phone number and this email. Ask at the counter next time you pay." />
        ) : (
          <Membership key={active.business._id} m={active} profile={data.profile} onChanged={reload} onRedeem={setRedeeming} />
        )}
      </PortalSheet>

      <RedeemDialog membership={active} reward={redeeming} onClose={() => setRedeeming(null)} onDone={reload} />
    </>
  );
}

function CardBack({ m, profile }) {
  const rules = m.business.loyaltyRules || { points: 1, purchaseAmount: 100 };
  const code = m.account.cardCode;
  return (
    <div className="flex h-full gap-4 sm:gap-5">
      {/* The QR holds a random card code only: no phone number, name or id */}
      <div className="flex w-[38%] max-w-[156px] shrink-0 flex-col items-center justify-center">
        <div className="w-full rounded-2xl bg-white p-2 shadow-[0_6px_18px_-8px_rgba(0,0,0,.45)] sm:p-2.5">
          {code ? (
            <QRCodeSVG value={qrValue(code)} size={256} level="M" marginSize={1} fgColor="#0B1F1C" bgColor="#FFFFFF" className="block h-auto w-full" title={`Member card QR for ${m.business.name}`} />
          ) : (
            <div className="grid aspect-square place-items-center text-center text-xs text-slate">Card code on its way</div>
          )}
        </div>
        <p className="code mt-2 text-center text-[13px] font-bold tracking-[0.12em] sm:text-sm">{formatCardCode(code)}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="min-w-0">
          <p className="line-clamp-2 font-display text-base font-bold leading-tight sm:text-lg">{m.business.name}</p>
          <p className="mt-0.5 text-xs opacity-70 max-sm:hidden">Member card</p>
        </div>
        <dl className="space-y-2 text-sm">
          <div className="min-w-0">
            <dt className="text-xs opacity-70">Member</dt>
            <dd className="truncate font-semibold">{profile?.name}</dd>
          </div>
          <div className="min-w-0 max-sm:hidden">
            <dt className="text-xs opacity-70">You earn</dt>
            <dd className="truncate font-semibold">
              {rules.points} pt per Rs. {num(rules.purchaseAmount)}
            </dd>
          </div>
        </dl>
        <p className="text-xs leading-snug opacity-75">
          Show this QR at the counter.<span className="max-sm:hidden"> No QR? Your phone number works too.</span>
        </p>
      </div>
    </div>
  );
}

function CardCodeRow({ m, onChanged }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const reset = async () => {
    setBusy(true);
    try {
      const { account } = await api(`/portal/card/${m.business._id}/reset`, { method: 'POST' });
      toast(`New card code ${formatCardCode(account.cardCode)}. The old QR no longer works.`);
      setAsking(false);
      onChanged();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 flex items-center justify-between gap-4 rounded-2xl bg-well px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        <QrCode className="mt-0.5 size-[18px] shrink-0 text-brand" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            Member card <span className="code ml-1 whitespace-nowrap font-bold">{formatCardCode(m.account.cardCode)}</span>
          </p>
          <p className="text-sm text-slate">Shared a photo of your card, or lost your phone? Get a new code and the old one stops working.</p>
        </div>
      </div>
      <Button size="sm" variant="outline" icon={RefreshCw} onClick={() => setAsking(true)} className="shrink-0 whitespace-nowrap">
        New code
      </Button>
      <Modal open={asking} onClose={() => setAsking(false)} title="Get a new card code?" description={`Your QR at ${m.business.name} changes now. The old QR, and any photo of it, stops working at the counter. Your points stay as they are.`}>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setAsking(false)}>Keep this code</Button>
          <Button icon={RefreshCw} loading={busy} onClick={reset}>Get a new code</Button>
        </div>
      </Modal>
    </div>
  );
}

function Membership({ m, profile, onChanged, onRedeem }) {
  const toast = useToast();
  const balance = m.account.availablePoints;
  const rules = m.business.loyaltyRules || { points: 1, purchaseAmount: 100 };
  const next = m.rewards.find((r) => r.requiredPoints > balance);
  const waiting = m.redemptions.filter((r) => r.source === 'portal' && !r.collectedAt);
  const [busy, setBusy] = useState(false);
  const ready = m.rewards.filter((r) => r.requiredPoints <= balance).length;

  const toggle = async (whatsapp) => {
    setBusy(true);
    try {
      await api(`/portal/consent/${m.business._id}`, { method: 'PATCH', body: { whatsapp } });
      toast(whatsapp ? `WhatsApp updates from ${m.business.name} are on` : `${m.business.name} will not send you WhatsApp messages`);
      onChanged();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // How much more shopping the next reward needs, from the shop's own rule
  const needed = next ? next.requiredPoints - balance : 0;
  const spend = next ? Math.ceil(needed / rules.points) * rules.purchaseAmount : 0;

  return (
    <div className="space-y-16">
      {waiting.length > 0 && (
        <section aria-labelledby="waiting-title" className="rounded-3xl bg-saffron-100 p-6 sm:p-7">
          <h2 id="waiting-title" className="text-[19px] font-semibold">Ready to collect</h2>
          <p className="mt-1 text-sm text-ink/70">Show the code at {m.business.name}'s counter and staff hand the reward over.</p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {waiting.map((r) => (
              <li key={r._id}>
                <CodeTicket code={r.code} title={r.rewardName} meta={`Redeemed ${dayLabel(r.createdAt).toLowerCase()} at ${time(r.createdAt)}`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="rewards" className="scroll-mt-8" aria-labelledby="rewards-title">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <h2 id="rewards-title" className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em]">Rewards at {m.business.name}</h2>
            <p className="mt-1 text-sm text-slate">
              {next ? <>About {rupees(spend * 100)} more shopping gets you {next.name}.</> : m.rewards.length ? 'You can afford every reward here.' : `${m.business.name} has not added rewards yet.`}
            </p>
          </div>
          {ready > 0 && <span className="text-sm font-semibold text-leaf">{ready} ready to redeem</span>}
        </div>
        {m.rewards.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {m.rewards.map((r) => (
              <li key={r._id}>
                <Coupon reward={r} balance={balance} onRedeem={() => onRedeem(r)} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={Gift} title="No rewards yet" text={`When ${m.business.name} adds rewards, you can redeem them here with your points.`} />
        )}
      </section>

      <div className="grid gap-x-14 gap-y-16 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="activity-title">
          <h2 id="activity-title" className="mb-5 text-[19px] font-semibold">Activity</h2>
          <Activity m={m} />
        </section>

        <section aria-labelledby="numbers-title">
          <h2 id="numbers-title" className="mb-5 text-[19px] font-semibold">Your numbers at {m.business.name}</h2>
          <dl className="divide-y divide-line/70 border-y border-line">
            {[
              ['Available now', <Points key="a" value={balance} className="text-base" />],
              ['Earned in total', num(m.account.totalEarned)],
              ['Spent on rewards', `${num(m.account.totalRedeemed)} · ${m.redemptions.length} ${m.redemptions.length === 1 ? 'reward' : 'rewards'}`],
              ['Visits', m.transactions[0] ? `${num(m.visits)} · last ${date(m.transactions[0].createdAt)}` : 'None yet'],
              ['Member since', date(m.account.createdAt)],
              ['You earn', `${rules.points} ${rules.points === 1 ? 'point' : 'points'} per Rs. ${num(rules.purchaseAmount)}`],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-3 text-sm">
                <dt className="text-slate">{k}</dt>
                <dd className="text-right font-semibold tabular">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl bg-well px-5 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <MessageCircle className="mt-0.5 size-[18px] shrink-0 text-leaf" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">WhatsApp updates</p>
                <p className="text-sm text-slate">A message when you earn points or redeem a reward. Nothing else.</p>
              </div>
            </div>
            <Switch checked={m.account.consent.whatsapp} onChange={toggle} disabled={busy} label={`WhatsApp updates from ${m.business.name}`} />
          </div>
          <CardCodeRow m={m} onChanged={onChanged} />
          <BirthdayRow m={m} profile={profile} onChanged={onChanged} />
          {m.referral && <ReferralRow m={m} />}
        </section>
      </div>
    </div>
  );
}

// Bonus points, in words. Other members appear by first name only.
function bonusTitle(b) {
  if (b.kind === 'birthday') return 'Birthday points';
  if (b.kind === 'referral') return b.relatedName ? `${b.relatedName} made their first purchase` : 'A friend made their first purchase';
  if (b.kind === 'referral_welcome') return b.relatedName ? `Welcome points from ${b.relatedName}’s code` : 'Welcome points from a friend’s code';
  return 'Bonus points';
}

// The member's own referral code at this shop, with Copy and Share on WhatsApp, and how their friends are doing
function ReferralRow({ m }) {
  const toast = useToast();
  const r = m.referral;
  const [copied, setCopied] = useState(false);
  const text = `Join ${m.business.name} rewards with my code ${r.code}${r.friendPoints ? ` and get ${r.friendPoints} bonus points` : ''}. Tell the cashier the code when you sign up.`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(r.code);
      setCopied(true);
      toast(`Code ${r.code} copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast(`Your code is ${r.code}`);
    }
  };
  const f = r.friends;
  return (
    <div className="mt-3 rounded-2xl bg-well px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        <UsersRound className="mt-0.5 size-[18px] shrink-0 text-brand" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            Invite friends <span className="code ml-1 whitespace-nowrap font-bold">{r.code}</span>
          </p>
          <p className="text-sm text-slate">
            {r.live
              ? `A friend who joins with your code gets ${num(r.friendPoints)} points. You get ${num(r.referrerPoints)} when they make their first purchase${r.maxPerMember ? `, for up to ${r.maxPerMember} friends` : ''}.`
              : `${m.business.name} has paused its referral programme.`}
          </p>
          {(f.joined > 0 || r.invitedBy) && (
            <p className="mt-1.5 text-xs text-slate">
              {f.joined > 0 && (
                <>
                  {f.joined} {f.joined === 1 ? 'friend' : 'friends'} joined · <span className="font-semibold text-saffron-600">+{num(f.earned)}</span> earned
                  {f.waiting > 0 && ` · ${f.waiting} still to make a first purchase`}
                </>
              )}
              {f.joined > 0 && r.invitedBy && ' · '}
              {r.invitedBy && `You joined with ${r.invitedBy.name}’s code`}
            </p>
          )}
        </div>
      </div>
      {r.live && (
        <div className="mt-3 flex flex-wrap gap-2 pl-[30px]">
          <Button size="sm" variant="outline" icon={copied ? Check : Copy} onClick={copy}>
            {copied ? 'Copied' : 'Copy code'}
          </Button>
          <Button size="sm" variant="outline" icon={Share2} as="a" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp
          </Button>
        </div>
      )}
    </div>
  );
}

// The member's birthday (day and month), and what this shop gives on the day
function BirthdayRow({ m, profile, onChanged }) {
  const [open, setOpen] = useState(false);
  const label = formatBirthday(profile?.birthday);
  const gift = m.birthdayBonus
    ? `${m.business.name} gives you ${num(m.birthdayBonus)} points on your birthday.`
    : label
      ? 'Shops with birthday points give you a gift on the day.'
      : 'Add it, and shops with birthday points give you a gift on the day.';
  return (
    <div className="mt-3 flex items-center justify-between gap-4 rounded-2xl bg-well px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        <Cake className="mt-0.5 size-[18px] shrink-0 text-saffron-600" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">{label ? `Your birthday, ${label}` : 'Your birthday'}</p>
          <p className="text-sm text-slate">{gift}</p>
        </div>
      </div>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} className="shrink-0 whitespace-nowrap">
        {label ? 'Change' : 'Add birthday'}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={label ? 'Change your birthday' : 'Add your birthday'} description="Every shop you belong to uses the same birthday.">
        <BirthdayEditor
          initial={profile?.birthday}
          onCancel={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            onChanged();
          }}
        />
      </Modal>
    </div>
  );
}

function Coupon({ reward, balance, onRedeem }) {
  const ready = balance >= reward.requiredPoints;
  const pct = Math.min(100, (balance / reward.requiredPoints) * 100);
  return (
    <article className={cx('relative flex h-full min-h-[124px] overflow-hidden rounded-2xl transition-shadow duration-200', ready ? 'bg-saffron-100 ring-1 ring-inset ring-saffron-500/45' : 'bg-well')}>
      {/* Stub: the price in points */}
      <div className="flex w-[104px] shrink-0 flex-col items-center justify-center px-3 py-5 text-center sm:w-[116px]">
        <span className={cx('font-display text-[30px] font-bold leading-none tracking-[-0.02em] tabular', ready ? 'text-saffron-600' : 'text-ink/80')}>{num(reward.requiredPoints)}</span>
        <span className={cx('mt-1.5 text-xs font-medium', ready ? 'text-saffron-600' : 'text-slate')}>points</span>
      </div>
      {/* Perforated edge with two notches cut out of the ticket */}
      <div className="relative w-0 shrink-0 border-l-2 border-dashed border-ink/[.12]" aria-hidden="true">
        <span className="absolute -left-[11px] -top-[10px] size-5 rounded-full bg-surface" />
        <span className="absolute -bottom-[10px] -left-[11px] size-5 rounded-full bg-surface" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <h3 className="font-semibold leading-snug">{reward.name}</h3>
          {reward.description && <p className="mt-0.5 line-clamp-2 text-sm text-slate">{reward.description}</p>}
        </div>
        {ready ? (
          <Button size="sm" icon={Ticket} onClick={onRedeem} className="self-start">
            Redeem
          </Button>
        ) : (
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[.08]">
              <div className="h-full rounded-full bg-saffron-500/80" style={{ width: `${pct}%` }} />
            </div>
            <span className="shrink-0 text-xs text-slate tabular">{num(reward.requiredPoints - balance)} more</span>
          </div>
        )}
      </div>
    </article>
  );
}

function Activity({ m }) {
  const [all, setAll] = useState(false);
  // Name the branch only when the shop's history has more than one
  const severalBranches = new Set(m.transactions.map((t) => t.branchId?.name).filter(Boolean)).size > 1;
  const items = useMemo(
    () =>
      [
        ...m.transactions.map((t) => ({ id: t._id, at: t.createdAt, kind: 'earn', title: `Spent ${rupees(t.purchaseAmountCents)}${severalBranches && t.branchId?.name ? ` at ${t.branchId.name}` : ''}`, points: t.pointsEarned })),
        ...(m.bonuses || []).map((b) => ({ id: b._id, at: b.createdAt, kind: 'bonus', bonus: b.kind, title: bonusTitle(b), points: b.points })),
        ...m.redemptions.map((r) => ({ id: r._id, at: r.createdAt, kind: 'spend', title: r.rewardName, points: r.pointsUsed, code: r.code, collected: r.collectedAt, source: r.source })),
      ].sort((a, b) => new Date(b.at) - new Date(a.at)),
    [m, severalBranches]
  );
  if (!items.length) {
    return <Empty icon={ArrowDownLeft} title="Nothing here yet" text="Your purchases and rewards show up here as they happen." />;
  }
  const shown = all ? items : items.slice(0, 10);
  const groups = [];
  for (const it of shown) {
    const label = dayLabel(it.at);
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
    groups.at(-1).items.push(it);
  }
  return (
    <div>
      {groups.map((g) => (
        <div key={g.label} className="mb-5 last:mb-0">
          <p className="mb-1.5 text-xs font-semibold text-slate">{g.label}</p>
          <ul className="-mx-3">
            {g.items.map((it) => (
              <li key={it.id} className="row-hover flex items-center gap-3 rounded-xl px-3 py-2.5">
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-full', it.kind === 'spend' ? 'bg-forest-50 text-brand' : 'bg-saffron-100 text-saffron-600')}>
                  {it.kind === 'earn' ? (
                    <ArrowDownLeft className="size-4" aria-hidden="true" />
                  ) : it.kind === 'bonus' ? (
                    it.bonus === 'birthday' ? <Cake className="size-4" aria-hidden="true" /> : <UsersRound className="size-4" aria-hidden="true" />
                  ) : (
                    <Gift className="size-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{it.title}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate">
                    {time(it.at)}
                    {it.kind === 'spend' && it.code && <span className="code">{it.code}</span>}
                    {it.kind === 'spend' && (it.collected ? <span>Collected</span> : it.source === 'portal' && <Badge tone="gold" className="py-0">Waiting</Badge>)}
                  </p>
                </div>
                <span className={cx('shrink-0 text-sm font-semibold tabular', it.kind === 'spend' ? 'text-slate' : 'points')}>
                  {it.kind === 'spend' ? '−' : '+'}
                  {num(it.points)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {items.length > 10 && (
        <button onClick={() => setAll((a) => !a)} className="mt-2 rounded-md text-sm font-semibold text-brand hover:underline" aria-expanded={all}>
          {all ? 'Show less' : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

export function CodeTicket({ code, title, meta, big = false }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the code stays on screen to read out */
    }
  };
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-surface px-4 py-3.5 shadow-[0_1px_2px_rgb(var(--c-shadow)/.08)] ring-1 ring-inset ring-line/80">
      <div className="min-w-0 flex-1">
        <p className={cx('code font-bold text-ink', big ? 'text-[34px] leading-none sm:text-[40px]' : 'text-2xl leading-tight')} translate="no">
          {code}
        </p>
        <p className="mt-1 truncate text-sm font-medium">{title}</p>
        {meta && <p className="text-xs text-slate">{meta}</p>}
      </div>
      <button onClick={copy} className="grid size-10 shrink-0 place-items-center rounded-lg text-slate transition-colors hover:bg-forest-50 hover:text-ink" aria-label={copied ? 'Code copied' : `Copy code ${code}`}>
        {copied ? <Check className="size-4 text-leaf" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}

function RedeemDialog({ membership, reward, onClose, onDone }) {
  const [state, setState] = useState({ step: 'confirm', busy: false, error: null, result: null });
  const requestId = useRef(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reward) {
      requestId.current = newRequestId(); // kept for retries, so a second tap never redeems twice
      setState({ step: 'confirm', busy: false, error: null, result: null });
    }
  }, [reward]);

  if (!membership) return null;
  const balance = membership.account.availablePoints;

  const redeem = async () => {
    setState((s) => ({ ...s, busy: true, error: null }));
    try {
      const result = await api('/portal/redemptions', {
        method: 'POST',
        body: { businessId: membership.business._id, rewardId: reward._id, requestId: requestId.current },
      });
      setState({ step: 'done', busy: false, error: null, result });
      onDone();
      if (!reduce) {
        const confetti = (await import('canvas-confetti')).default;
        confetti({ particleCount: 90, spread: 70, startVelocity: 38, origin: { y: 0.45 }, colors: ['#F4B23E', '#FDF0D5', '#C9820A', '#23A26D'], disableForReducedMotion: true, zIndex: 70 });
      }
    } catch (err) {
      setState((s) => ({ ...s, busy: false, error: err }));
    }
  };

  const done = state.step === 'done';
  return (
    <Modal
      open={Boolean(reward)}
      onClose={state.busy ? () => {} : onClose}
      title={done ? 'Your reward is ready' : `Redeem ${reward?.name ?? ''}?`}
      description={done ? `Show this code at ${membership.business.name}'s counter.` : `${membership.business.name} · ${num(reward?.requiredPoints)} points`}
    >
      {reward && !done && (
        <div className="space-y-4">
          <dl className="divide-y divide-line/70 rounded-2xl bg-well text-sm">
            <div className="flex justify-between px-4 py-3">
              <dt className="text-slate">Balance now</dt>
              <dd className="font-semibold tabular">{num(balance)}</dd>
            </div>
            <div className="flex justify-between px-4 py-3">
              <dt className="text-slate">{reward.name}</dt>
              <dd className="font-semibold tabular text-rose dark:text-[#F08A9B]">−{num(reward.requiredPoints)}</dd>
            </div>
            <div className="flex justify-between px-4 py-3">
              <dt className="font-semibold">Balance after</dt>
              <dd>
                <Points value={balance - reward.requiredPoints} className="font-semibold" />
              </dd>
            </div>
          </dl>
          <p className="text-sm text-slate">
            The points come off now and you get a short code. Staff hand the reward over when they see it, today or on your next visit.
          </p>
          <ErrorNote error={state.error} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose} disabled={state.busy}>
              Not now
            </Button>
            <Button onClick={redeem} loading={state.busy} icon={Ticket} data-autofocus>
              Redeem for {num(reward.requiredPoints)} points
            </Button>
          </div>
        </div>
      )}
      {done && state.result && (
        <div className="space-y-4">
          <motion.div initial={reduce ? false : { scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', duration: 0.5, bounce: 0.2 }}>
            <CodeTicket big code={state.result.redemption.code} title={state.result.redemption.rewardName} meta={`New balance: ${num(state.result.balance ?? balance)} points`} />
          </motion.div>
          <p className="text-sm text-slate">The code stays in your wallet under Ready to collect until the reward is handed over.</p>
          <div className="flex justify-end">
            <Button onClick={onClose} icon={Check} data-autofocus>
              Done
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
