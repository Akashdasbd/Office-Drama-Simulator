import Link from "next/link";
import { Award, Medal, Users, Vote } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white">
            <Medal className="h-5 w-5" />
          </span>
          <span className="font-bold text-slate-900">Office Drama Simulator</span>
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Log in
          </Link>
          <Link href="/register" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700">
            Get started
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pt-12 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-violet-600">
          Office Drama Simulator
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Turn office life into a fun competition.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-600">
          Create playful awards, nominate your teammates, vote on the drama, and watch the leaderboard
          crown the office legend.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/register" className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-medium text-white hover:bg-violet-700">
            Create your workspace
          </Link>
          <Link href="/login" className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Log in
          </Link>
        </div>
      </section>

      <section className="mx-auto mt-16 grid max-w-5xl gap-4 px-6 pb-16 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Award, title: "Awards", text: "Funny categories with point values." },
          { icon: Users, title: "Nominations", text: "Nominate teammates with a reason." },
          { icon: Vote, title: "Voting", text: "One vote per round, approved candidates only." },
          { icon: Medal, title: "Leaderboard", text: "Points add up to office glory." },
        ].map((feature) => (
          <div key={feature.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <feature.icon className="h-6 w-6 text-violet-500" />
            <h2 className="mt-3 font-semibold text-slate-900">{feature.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{feature.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
