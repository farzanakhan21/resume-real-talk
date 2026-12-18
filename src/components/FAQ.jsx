import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

const GENERAL = [
  {
    q: 'Is the first analysis really free?',
    a: 'Yes. No credit card needed. Upload your resume, fill in the role details, and get your roast instantly.',
  },
  {
    q: 'Is my resume safe?',
    a: "We read the text of your resume to write your report, then throw the file away - we don't keep your resume. Your report is available from your unique link for 30 days (free roasts) or 90 days (each paid report), then deleted. We never sell your data. The full details, including which services process it, are in our Privacy Policy. To have your data deleted sooner, email farzana@noturregularhr.com.",
  },
  {
    q: 'How accurate is the feedback?',
    a: "I've been reviewing resumes since 2016 across hospitality, tech and startups. I've built that experience into this tool so it gives you the same honest, specific advice I'd give you if you were my friend. It's a strong starting point - not a guarantee - but it's a lot more useful than generic career tips.",
  },
  {
    q: 'Who built this?',
    a: "Me - Farzana. I got tired of watching talented people get overlooked because their resume wasn't telling the right story - and because nobody talks about the other ways to get noticed. So I built the tool I'd use if I was talking to a friend.",
  },
  {
    q: 'Can I use this for any role or industry?',
    a: "Yes. The more specific you are about the role you're targeting, the more tailored the feedback. I'd recommend being as specific as possible.",
  },
  {
    q: "What's the difference between free and paid?",
    a: "The free report shows your overall score, category scores and top issues - enough to know something's wrong. Paid access explains why and gives you a full plan to fix it - detailed recommendations, rewrite suggestions, LinkedIn profile rewrite, networking strategy, 30-day action plan and a PDF download. During beta, one payment gets you 30 days of unlimited full roasts, so you can make changes and get roasted again.",
  },
  {
    q: 'What does "unlimited roasts" mean?',
    a: "During beta, one payment gets you 30 days of unlimited full roasts from the day you pay. Upload revised versions, test different target roles, watch your score move. No subscription, nothing renews. It's for your own career - please don't use it to roast other people's resumes. To keep things fast and fair, roasts run one at a time and at a steady pace (up to 5 an hour and 10 a day). There's no cap on the total.",
  },
  {
    q: 'How long can I access my reports?',
    a: "Each full report stays online for 90 days from when it was generated or unlocked - open it on any device from the link we email you, or use 'Find my reports'. The PDF is yours to keep forever.",
  },
  {
    q: 'Is unlimited roasting permanent?',
    a: "It's a beta perk. We might change the offer after beta, but never for what you've already bought - if you buy during beta, you get your full 30 days.",
  },
  {
    q: "What's coming next?",
    a: "This is just the start. I'm building out tools for navigating difficult workplace conversations, making the case for your promotion, and recognising toxic workplaces before they take a toll. Stay tuned.",
  },
]

const PRIVACY_LEGAL = [
  {
    q: 'Is my resume stored or shared?',
    a: "We don't store your resume file. Its text is sent to our AI provider (Anthropic) to write your report. The report itself is stored in our database so you can open it from your unique link for 30 days (free roasts) or 90 days (each paid report), then deleted. We use a small number of service providers to run the product - they're listed in our Privacy Policy. We never sell your data. To have it deleted sooner, email farzana@noturregularhr.com.",
  },
  {
    q: 'What data do you collect and what are my rights?',
    a: 'We collect your email address, the role details you enter, the text of your resume (used to write your report, not kept) and the report itself. Marketing emails are only sent if you tick the box to opt in. You can ask to access, correct or delete your data at any time by emailing farzana@noturregularhr.com. See our Privacy Policy for the full detail.',
  },
  {
    q: 'Is this tool powered by AI?',
    a: 'Yes. Roast My Resume uses AI to generate your analysis. The tool is built on 10 years of hiring-side experience - the questions it asks, the framework it uses, and the way it interprets your resume all come from real HR expertise. The AI delivers it, the human thinking behind it is what makes it different.',
  },
  {
    q: 'Are results guaranteed?',
    a: 'No. Roast My Resume provides career insight and strategic feedback to help you understand how your resume is being perceived. It is not a guarantee of employment outcomes. Always apply your own judgement and seek professional advice where needed.',
  },
  {
    q: 'What is your refund policy?',
    a: "If something goes wrong - your report doesn't arrive, it's missing sections, or it isn't what we described - email farzana@noturregularhr.com and we'll put it right - a fix, a fresh roast or a refund, depending on the problem. Where the problem is major, you can choose a refund. A failed roast never uses up your purchase. Nothing here limits your rights under the Australian Consumer Law.",
  },
]

function FaqItem({ q, a, id, open, onToggle }) {
  return (
    <div className={`lp-faq-item${open ? ' lp-faq-item--open' : ''}`}>
      <button
        className="lp-faq-item__q"
        onClick={() => onToggle(id)}
        aria-expanded={open}
      >
        <span>{q}</span>
        <span className="lp-faq-item__icon">{open ? '−' : '+'}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="lp-faq-item__a"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          >
            <p>{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function FAQ() {
  const [open, setOpen] = useState(null)

  const toggle = (id) => setOpen(open === id ? null : id)

  return (
    <div className="lp-faq">
      <div className="lp-faq__list">
        {GENERAL.map(({ q, a }, i) => (
          <FaqItem key={i} id={`g-${i}`} q={q} a={a} open={open === `g-${i}`} onToggle={toggle} />
        ))}
      </div>

      <div className="lp-faq__section-label">
        <span>✦ privacy &amp; legal</span>
      </div>

      <div className="lp-faq__list">
        {PRIVACY_LEGAL.map(({ q, a }, i) => (
          <FaqItem key={i} id={`l-${i}`} q={q} a={a} open={open === `l-${i}`} onToggle={toggle} />
        ))}
      </div>
    </div>
  )
}
