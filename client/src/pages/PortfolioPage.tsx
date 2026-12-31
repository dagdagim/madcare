import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MapPin, Phone, Plus } from 'lucide-react';
import { BookingDialog, BookingStart } from './site/BookingDialog';
import { returningBooking } from './site/bookingPayment';
import { CONCERNS, DOCTORS, HOURS, QUESTIONS, SERVICES } from './site/content';
import { useRows } from '../utils/motion';
import { VisitModel } from './site/VisitModel';

const PHONE = '+251 11 550 0000';
const tel = `tel:${PHONE.replace(/\s/g, '')}`;
const NAV = [['#visit', 'Your visit'], ['#care', 'Care'], ['#doctors', 'Doctors'], ['#questions', 'Questions'], ['#find-us', 'Find us']];

const Mark = () => <svg viewBox="0 0 32 32" className="w-9 h-9 shrink-0" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#11706C" /><path d="M13 7h6v6h6v6h-6v6h-6v-6H7v-6h6z" fill="#fff" /></svg>;

/** The hospital's public website. */
export const PortfolioPage: React.FC = () => {
  const [booking, setBooking] = useState<BookingStart | null>(() => { const back = returningBooking(); return back && { back }; });
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = useRows<HTMLUListElement>('doctors', 'transparent');
  // The menu marks the part of the page that is being read.
  const [here, setHere] = useState('');
  useEffect(() => {
    const watch = new IntersectionObserver(seen => seen.forEach(s => s.isIntersecting && setHere(`#${s.target.id}`)), { rootMargin: '-30% 0px -65%' });
    NAV.forEach(([id]) => { const part = document.querySelector(id); if (part) watch.observe(part); });
    return () => watch.disconnect();
  }, []);
  const doctors = DOCTORS.filter(d => !q || `${d.name} ${d.role} ${d.department} ${d.helpsWith.join(' ')}`.toLowerCase().includes(q));

  return (
    <div className="site min-h-screen overflow-x-clip bg-white text-deep-navy">
      <a href="#visit" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to the content</a>
      <header className="sticky top-0 z-30 bg-white border-b border-border-gray">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4">
          <a href="#top" className="flex items-center gap-2.5 mr-auto" aria-label="MediCare General Hospital, top of the page"><Mark /><span className="font-bold leading-tight">MediCare<span className="block text-xs font-normal text-muted-navy">General Hospital</span></span></a>
          <nav aria-label="Main" className="hidden lg:flex items-center gap-1 text-sm font-semibold">{NAV.map(([href, label]) => <a key={href} href={href} data-mark="line" aria-current={here === href ? 'true' : undefined} className="px-3 py-2 border-b-[3px] border-transparent hover:border-border-gray aria-[current]:border-brand-600">{label}</a>)}</nav>
          <Link to="/login" className="hidden sm:inline-flex btn btn-quiet">Staff sign in</Link>
          <button className="btn btn-primary !min-h-[44px]" onClick={() => setBooking({})}>Book<span className="hidden sm:inline -ml-1">an appointment</span></button>
        </div>
      </header>

      <main id="top">
        <section id="visit" className="bg-gradient-to-b from-[#E9F3F1] to-white scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-14 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-x-12 gap-y-6 items-center">
            <div>
              <h1 className="text-[2.6rem] leading-[1.06] sm:text-6xl xl:text-[4.4rem] font-bold tracking-tight text-balance">See a doctor in Addis Ababa.</h1>
              <p className="mt-5 text-lg sm:text-xl leading-relaxed max-w-[34rem]">Clinics, laboratory, X-ray and pharmacy are around one courtyard in Bole, so a visit is one short walk.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button className="btn btn-primary !text-base !px-6 !py-3.5" onClick={() => setBooking({})}>Book an appointment</button>
                <a className="btn btn-quiet !text-base !px-6 !py-3.5" href={tel}><Phone className="w-5 h-5" />{PHONE}</a>
              </div>
              <p className="mt-7 border-l-4 border-rose-700 pl-4 text-sm max-w-[34rem]"><strong className="block text-base">Emergency?</strong>Come straight in, day or night. You are treated first and pay later.</p>
            </div>
            <VisitModel />
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-x-12 gap-y-6">
          <div><h2 className="site-h2">What do you need help with?</h2><p className="mt-3 max-w-md">Pick the closest one. We choose the right clinic for you.</p></div>
          <ul className="border-t-2 border-deep-navy">
            {CONCERNS.map(c => <li key={c.label}><button onClick={() => setBooking({ department: c.department, reason: c.label })} className="group w-full flex items-center gap-4 py-4 text-left border-b border-border-gray hover:bg-brand-50 hover:px-3 transition-[padding,background-color] duration-200"><span className="flex-1"><span className="block text-lg font-bold">{c.label}</span><span className="text-sm text-muted-navy">{c.note}</span></span><ChevronRight className="w-5 h-5 text-brand-700" /></button></li>)}
          </ul>
        </section>

        <section id="care" className="bg-aqua-mist scroll-mt-16"><div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="site-h2">Care at MediCare</h2>
          <dl className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-8">{SERVICES.map(s => <div key={s.name}><dt className="text-xl font-bold">{s.name}</dt><dd className="mt-1.5 leading-relaxed text-muted-navy">{s.text}</dd></div>)}</dl>
        </div></section>

        <section id="doctors" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 scroll-mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4"><h2 className="site-h2">Doctors</h2><input className="field sm:!w-80 !py-2.5" aria-label="Search doctors" placeholder="Name, department or problem" value={query} onChange={e => setQuery(e.target.value)} /></div>
          <ul ref={list} className="relative mt-6 border-t-2 border-deep-navy">
            {doctors.map(d => (
              <li key={d.name} className="py-6 border-b border-border-gray grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-x-8 gap-y-3 items-center">
                <div><h3 className="text-xl font-bold">{d.name}</h3><p>{d.role}</p><p className="text-sm text-muted-navy">{d.qualifications}</p></div>
                <p className="text-muted-navy">{d.helpsWith.join(', ')}</p>
                <p className="text-sm"><strong className="block">{d.days}</strong>{d.hours}<span className="block">{d.fee} a visit</span></p>
                <button className="btn btn-quiet !min-h-[44px]" aria-label={`Book with ${d.name}`} onClick={() => setBooking({ department: d.department, doctorName: d.name })}>Book</button>
              </li>
            ))}
            {!doctors.length && <li className="py-10 text-muted-navy">No doctor matches “{query}”. Clear the search, or call {PHONE}.</li>}
          </ul>
        </section>

        <section id="questions" className="bg-aqua-mist scroll-mt-16"><div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-x-12 gap-y-6">
          <h2 className="site-h2">Questions before you come</h2>
          <div className="border-t-2 border-deep-navy">{QUESTIONS.map(x => <details key={x.q} className="group border-b border-[#C3D2D4]"><summary className="flex items-center justify-between gap-4 py-4 text-lg font-bold cursor-pointer list-none [&::-webkit-details-marker]:hidden">{x.q}<Plus className="w-5 h-5 shrink-0 transition-transform duration-200 group-open:rotate-45" /></summary><p className="pb-5 max-w-2xl leading-relaxed">{x.a}</p></details>)}</div>
        </div></section>
      </main>

      <footer id="find-us" className="bg-deep-navy text-white scroll-mt-16"><div className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-8">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-x-12 gap-y-10">
          <div className="space-y-4"><h2 className="site-h2">Find us</h2>
            <p className="flex gap-3 text-lg"><MapPin className="w-6 h-6 shrink-0 text-soft-aqua" />Bole Medhanialem Avenue, Healthcare City, Addis Ababa</p>
            <p className="flex gap-3 text-lg"><Phone className="w-6 h-6 shrink-0 text-soft-aqua" /><span><a className="underline underline-offset-4 focus-visible:!outline-white" href={tel}>{PHONE}</a><br /><a className="underline underline-offset-4 focus-visible:!outline-white" href="tel:+251911234567">+251 911 234 567</a></span></p>
            <p><a className="underline underline-offset-4 focus-visible:!outline-white" href="mailto:contact@medcare.com">contact@medcare.com</a></p></div>
          <dl className="border-t border-white/30">{HOURS.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-6 py-3.5 border-b border-white/30"><dt>{k}</dt><dd className="font-bold">{v}</dd></div>)}</dl>
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-x-8 gap-y-3 text-sm text-white/85">
          <p>© {new Date().getFullYear()} MediCare General Hospital. Built by Tobya and <a className="underline hover:text-white" href="https://dagimbekelebunera.vercel.app/" target="_blank" rel="noopener noreferrer">Dagim Bekele</a>.</p>
          <Link className="underline hover:text-white focus-visible:!outline-white" to="/login">Staff sign in</Link>
        </div>
      </div></footer>
      {booking && <BookingDialog start={booking} onClose={() => setBooking(null)} />}
    </div>
  );
};

export default PortfolioPage;
