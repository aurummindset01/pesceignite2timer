import { PARTNER_LOGOS } from '../data/igniteEvent';

interface PartnerLogoSliderProps {
  activeIndex: number;
}

export function PartnerLogoSlider({ activeIndex }: PartnerLogoSliderProps) {
  const total = PARTNER_LOGOS.length;
  const visibleLogos = [
    PARTNER_LOGOS[activeIndex % total],
    PARTNER_LOGOS[(activeIndex + 1) % total],
    PARTNER_LOGOS[(activeIndex + 2) % total],
  ];

  return (
    <footer className="w-full shrink-0 pt-1 pb-0.5 flex flex-col gap-1">
      {/* Compact Top Rule & Organisers Label */}
      <div className="flex items-center justify-between gap-4 border-t border-white/12 pt-1.5">
        <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] uppercase text-[#D4B28C] whitespace-nowrap">
          Organisers
        </span>

        {/* Passive slide progress indicators */}
        <div aria-hidden="true" className="flex items-center gap-1.5">
          {PARTNER_LOGOS.map((logo, idx) => {
            const isCurrent = idx === activeIndex % total;
            return (
              <span
                key={logo.id}
                className={`h-1 rounded-full transition-all duration-300 ${
                  isCurrent ? 'w-5 bg-[#C69C6D]' : 'w-1.5 bg-white/20'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Screen-Proportioned Larger Full-Color Organiser Logos (guaranteed zero overflow) */}
      <div
        className="relative w-full flex items-center justify-center overflow-hidden"
        style={{ height: 'clamp(54px, 9.2vh, 78px)' }}
      >
        <div
          key={`slide-${activeIndex}`}
          data-testid="partner-logo-pair"
          className="animate-logo-slide-in flex w-full items-center justify-around gap-5 sm:gap-10 px-2"
        >
          {visibleLogos.map((logo) => (
            <div
              key={logo.id}
              className="flex h-full items-center justify-center px-1"
            >
              <img
                src={logo.src}
                alt={`${logo.name} — ${logo.role}`}
                referrerPolicy="no-referrer"
                className="w-auto max-w-[175px] sm:max-w-[230px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                style={{ maxHeight: 'clamp(44px, 7.8vh, 66px)' }}
              />
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}
