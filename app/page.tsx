import ChipScroll from "@/components/ChipScroll";

export default function Home() {
  return (
    <main className="bg-[#050505]">
      <ChipScroll />

      <footer
        id="contact"
        className="relative border-t border-white/5 bg-[#050505] px-6 py-24 sm:px-12"
      >
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 text-center">
          <p className="text-xs tracking-[0.25em] text-white/40 uppercase">
            NeuralCore X1
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-white/90 sm:text-3xl">
            Ready to redefine compute?
          </h2>
          <p className="max-w-lg text-base leading-relaxed text-white/60">
            Join the waitlist for early access to the world&apos;s most advanced
            AI accelerator — engineered for training, inference, and everything
            in between.
          </p>
          <form className="mt-4 flex w-full max-w-md flex-col gap-3 sm:flex-row">
            <input
              type="email"
              placeholder="you@company.com"
              aria-label="Email address"
              className="flex-1 rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-white/90 placeholder:text-white/30 outline-none transition-colors focus:border-white/30"
            />
            <button
              type="submit"
              className="rounded-full bg-white px-6 py-3 text-sm font-medium tracking-wide text-[#050505] transition-opacity hover:opacity-90"
            >
              Join Waitlist
            </button>
          </form>
          <p className="mt-8 text-xs text-white/30">
            © {new Date().getFullYear()} NeuralCore. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}
