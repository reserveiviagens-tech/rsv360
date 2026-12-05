import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Droplets,
  MapPin,
  Star,
} from "lucide-react";
import "./BookDeck3D.css";

export type BookDeckTicket = {
  id: string;
  name: string;
  category: string;
  place: string;
  subtitle: string;
  price: number;
  rating: number;
  badge: string;
  benefit: string;
  image: string;
};

export type BookDeck3DProps = {
  items: BookDeckTicket[];
  initialIndex?: number;
  title?: string;
  description?: string;
};

const formatPrice = (amount: number) =>
  amount.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  });

type SideCardProps = {
  ticket: BookDeckTicket;
  side: "previous" | "next";
  reducedMotion: boolean;
  onSelect: () => void;
};

function SideCard({ ticket, side, reducedMotion, onSelect }: SideCardProps) {
  return (
    <motion.button
      className={`bd3d-side-card bd3d-side-card--${side}`}
      type="button"
      onClick={onSelect}
      aria-label={`Selecionar ${ticket.name}`}
      initial={reducedMotion ? false : { opacity: 0.34 }}
      animate={{ opacity: 0.64 }}
      whileHover={{ opacity: 0.92 }}
      whileFocus={{ opacity: 0.92 }}
      transition={{
        duration: reducedMotion ? 0.16 : 0.42,
        ease: "easeOut",
      }}
      data-testid={`side-card-${side}-${ticket.id}`}
    >
      <span
        className="bd3d-side-photo"
        style={{
          backgroundImage: `linear-gradient(180deg, #17233908 20%, #172339d6), url("${ticket.image}")`,
        }}
        aria-hidden="true"
      />
      <span className="bd3d-side-direction">
        {side === "previous" ? "ANTERIOR" : "PRÓXIMO"}
      </span>
      <span className="bd3d-side-copy">
        <small>
          {ticket.category} · {ticket.place.split(",")[0]}
        </small>
        <strong>{ticket.name}</strong>
        <span>{formatPrice(ticket.price)} <small>/ pessoa</small></span>
      </span>
    </motion.button>
  );
}

export function BookDeck3D({
  items,
  initialIndex = 0,
  title = "Ingressos em destaque",
  description = "Escolha uma experiência e navegue pelo baralho.",
}: BookDeck3DProps) {
  const safeInitialIndex = items.length
    ? Math.min(Math.max(initialIndex, 0), items.length - 1)
    : 0;
  const [index, setIndex] = useState(safeInitialIndex);
  const [direction, setDirection] = useState(1);
  const [compactMotion, setCompactMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 720px)").matches,
  );
  const startX = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = prefersReducedMotion ?? false;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const syncMotionProfile = () => setCompactMotion(media.matches);
    syncMotionProfile();
    media.addEventListener("change", syncMotionProfile);
    return () => media.removeEventListener("change", syncMotionProfile);
  }, []);

  useEffect(() => {
    setIndex((current) =>
      items.length ? Math.min(current, items.length - 1) : 0,
    );
  }, [items.length]);

  const move = useCallback(
    (step: number) => {
      if (items.length < 2) return;
      setDirection(step >= 0 ? 1 : -1);
      setIndex((current) => (current + step + items.length) % items.length);
    },
    [items.length],
  );

  const select = (nextIndex: number) => {
    if (nextIndex === index || nextIndex < 0 || nextIndex >= items.length) return;
    setDirection(nextIndex > index ? 1 : -1);
    setIndex(nextIndex);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    startX.current = event.clientX;
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (startX.current === null) return;
    const delta = event.clientX - startX.current;
    const swipeThreshold = Math.max(
      36,
      Math.min(72, event.currentTarget.clientWidth * 0.08),
    );
    if (Math.abs(delta) > swipeThreshold) move(delta < 0 ? 1 : -1);
    startX.current = null;
  };

  const travelDistance = compactMotion ? 96 : 146;
  const turnAngle = compactMotion ? 24 : 31;
  const depthDistance = compactMotion ? -62 : -96;
  const reducedTravel = compactMotion ? 16 : 24;
  const reducedTurn = compactMotion ? 6 : 8;
  const reducedDepth = compactMotion ? -8 : -12;

  const cardMotion = reducedMotion
    ? {
        enter: (dir: number) => ({
          opacity: 0.82,
          x: dir * reducedTravel,
          z: reducedDepth,
          rotateY: dir * -reducedTurn,
          scale: 0.98,
        }),
        center: { opacity: 1, x: 0, z: 18, rotateY: 0, scale: 1 },
        exit: (dir: number) => ({
          opacity: 0.58,
          x: dir * -(reducedTravel + 4),
          z: reducedDepth - 13,
          rotateY: dir * (reducedTurn + 1),
          scale: 0.96,
        }),
      }
    : {
        enter: (dir: number) => ({
          opacity: 0.3,
          x: dir * travelDistance,
          z: depthDistance,
          rotateY: dir * -turnAngle,
          rotateZ: dir * -0.8,
          scale: 0.91,
        }),
        center: {
          opacity: 1,
          x: 0,
          z: 30,
          rotateY: 0,
          rotateZ: 0,
          scale: 1,
        },
        exit: (dir: number) => ({
          opacity: 0.2,
          x: dir * -(travelDistance - 10),
          z: depthDistance + 4,
          rotateY: dir * (turnAngle - 1),
          rotateZ: dir * 0.8,
          scale: 0.92,
        }),
      };

  const transition = reducedMotion
    ? { duration: 0.22, ease: "easeOut" as const }
    : { type: "spring" as const, stiffness: 150, damping: 23, mass: 0.9 };

  if (items.length === 0) {
    return (
      <section className="bd3d-empty" role="status">
        Nenhum ingresso disponível para exibir.
      </section>
    );
  }

  const active = items[index];
  const previousIndex = (index - 1 + items.length) % items.length;
  const nextIndex = (index + 1) % items.length;
  const previous = items.length > 1 ? items[previousIndex] : null;
  const next = items.length > 1 ? items[nextIndex] : null;

  return (
    <section className="bd3d" aria-label={title} data-testid="book-deck">
      <header className="bd3d-heading">
        <p className="bd3d-eyebrow"><span /> RSV360° · EXPERIÊNCIAS</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>

      <div className="bd3d-carousel">
        <button
          className="bd3d-arrow bd3d-arrow--previous"
          type="button"
          aria-label="Ingresso anterior"
          onClick={() => move(-1)}
          disabled={items.length < 2}
          data-testid="button-previous"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>

        <div
          className="bd3d-stage"
          tabIndex={0}
          role="region"
          aria-roledescription="carrossel"
          aria-label="Baralho 3D de ingressos. Use as setas do teclado para navegar."
          data-single={items.length < 2}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              move(1);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              move(-1);
            }
          }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            startX.current = null;
          }}
          data-testid="carousel-stage"
        >
          <span className="bd3d-ground-shadow" aria-hidden="true" />

          {previous && (
            <SideCard
              key={`previous-${previous.id}`}
              ticket={previous}
              side="previous"
              reducedMotion={reducedMotion}
              onSelect={() => select(previousIndex)}
            />
          )}
          {next && (
            <SideCard
              key={`next-${next.id}`}
              ticket={next}
              side="next"
              reducedMotion={reducedMotion}
              onSelect={() => select(nextIndex)}
            />
          )}

          <AnimatePresence custom={direction} mode="sync">
            <motion.article
              key={active.id}
              className="bd3d-ticket bd3d-ticket--active"
              custom={direction}
              variants={cardMotion}
              initial={reducedMotion ? false : "enter"}
              animate="center"
              exit="exit"
              transition={transition}
              aria-label={`${active.name}, ${formatPrice(active.price)} por pessoa`}
              data-testid={`active-card-${active.id}`}
            >
              <div
                className="bd3d-photo"
                style={{ backgroundImage: `url("${active.image}")` }}
                role="img"
                aria-label={`Imagem de ${active.name}`}
              >
                <span className="bd3d-badge">{active.badge}</span>
                <span className="bd3d-location">
                  <MapPin size={14} aria-hidden="true" />
                  {active.place}
                </span>
              </div>

              <div className="bd3d-ticket-info">
                <div className="bd3d-overline">
                  <span>{active.category}</span>
                  <span className="bd3d-rating">
                    <Star size={13} fill="currentColor" aria-hidden="true" />
                    {active.rating.toFixed(1)}
                    <small>avaliação</small>
                  </span>
                </div>

                <h2>{active.name}</h2>
                <p className="bd3d-subtitle">{active.subtitle}</p>

                <div className="bd3d-benefit">
                  <Check size={14} aria-hidden="true" />
                  {active.benefit}
                </div>

                <div className="bd3d-facts">
                  <span><Clock3 size={13} aria-hidden="true" /> Dia de diversão</span>
                  <span><Droplets size={13} aria-hidden="true" /> Para toda a família</span>
                </div>

                <div className="bd3d-card-bottom">
                  <div>
                    <span className="bd3d-price-label">a partir de</span>
                    <strong className="bd3d-price">
                      {formatPrice(active.price)} <small>/ pessoa</small>
                    </strong>
                  </div>
                </div>
              </div>
            </motion.article>
          </AnimatePresence>
        </div>

        <button
          className="bd3d-arrow bd3d-arrow--next"
          type="button"
          aria-label="Próximo ingresso"
          onClick={() => move(1)}
          disabled={items.length < 2}
          data-testid="button-next"
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="bd3d-controls">
        <span className="bd3d-count" aria-hidden="true">
          {String(index + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
        </span>
        <div className="bd3d-dots" role="group" aria-label="Escolher ingresso">
          {items.map((ticket, itemIndex) => (
            <button
              key={ticket.id}
              className={`bd3d-dot ${itemIndex === index ? "is-active" : ""}`}
              type="button"
              aria-label={`Ver ${ticket.name}`}
              aria-current={itemIndex === index ? "true" : undefined}
              onClick={() => select(itemIndex)}
              data-testid={`button-dot-${ticket.id}`}
            />
          ))}
        </div>
      </div>

      <p className="bd3d-help">
        <ArrowLeft size={13} aria-hidden="true" />
        Use as setas, os pontos ou deslize para navegar
        <ArrowRight size={13} aria-hidden="true" />
      </p>
      <p className="bd3d-live-region" aria-live="polite" aria-atomic="true">
        {active.name}, {formatPrice(active.price)}
      </p>
    </section>
  );
}
