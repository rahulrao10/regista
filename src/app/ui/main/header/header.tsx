import { Link } from "@remix-run/react";
import { SelctTheme } from "./select-theme";
import { UserProfile } from "./user-profile";

export const Header = (): JSX.Element => {
  return (
    <header className="relative z-10 flex w-full items-center justify-between border-b border-line bg-surface px-5 py-2">
      <section>
        <Link
          to="/"
          className="flex cursor-pointer items-center rounded px-3 py-2 text-ink hover:bg-brand-tint hover:text-brand"
        >
          <img src="/images/regista.svg" width={24} height={24} alt="Regista" />
          <span className="ml-2 font-semibold">Regista</span>
        </Link>
      </section>
      <section className="flex items-center gap-4">
        <SelctTheme />
        <UserProfile />
      </section>
    </header>
  );
};
