import { useI18n } from "@jsudc/react";
import { ArrowRight, MessagesSquare } from "lucide-react";
import { marked } from "marked";
import { Link } from "react-router";
import { BRAND_PARAM, type Brand } from "./brand";

interface Layer {
  id: string;
  title: string;
  body: string;
  link: string;
  brand: Brand;
}

const LAYERS: Layer[] = [
  { id: "kit", title: "KIT_TITLE", body: "KIT_BODY", link: "KIT_LINK", brand: "default" },
  { id: "brand", title: "BRAND_TITLE", body: "BRAND_BODY", link: "BRAND_LINK", brand: "acme" },
];

/** `/udc/companies` with `brand` picked on arrival (shell/brand.ts, useBrandFromUrl). */
export const companiesWith = (brand: Brand): string => `/udc/companies?${BRAND_PARAM}=${brand}`;

/**
 * `/examples`: the two layers of @jsudc/react the app proves, each with a link to see it,
 * and the mailbox (0.4.0): a screen of the host's own with an embedded view.
 */
export function ExamplesPage() {
  const { t } = useI18n();
  return (
    <div className="udc-scroll-thin min-h-0 flex-1 overflow-y-auto" data-testid="examples-page">
      <div className="mx-auto max-w-3xl px-8 py-7">
        <h1 className="text-lg font-semibold tracking-tight">{t("EXAMPLES", "TITLE")}</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">{t("EXAMPLES", "LEAD")}</p>
        {LAYERS.map((layer) => (
          <section
            key={layer.id}
            data-testid={`examples-${layer.id}`}
            className="mt-6 rounded-lg border border-border bg-surface p-5"
          >
            <h2 className="text-[15px] font-semibold">{t("EXAMPLES", layer.title)}</h2>
            <p
              className="udc-prose mt-2 text-[13px] leading-relaxed"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
              dangerouslySetInnerHTML={{
                __html: marked.parseInline(t("EXAMPLES", layer.body), { async: false }),
              }}
            />
            <Link
              to={companiesWith(layer.brand)}
              data-testid={`examples-link-${layer.brand}`}
              className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
            >
              {t("EXAMPLES", layer.link)}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </section>
        ))}
        <section
          data-testid="examples-mail"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "MAIL_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "MAIL_BODY"), { async: false }),
            }}
          />
          <Link
            to="/mail"
            data-testid="examples-link-mail"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
          >
            <MessagesSquare className="size-3.5" aria-hidden />
            {t("EXAMPLES", "MAIL_LINK")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </section>
        <section
          data-testid="examples-layout"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "LAYOUT_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "LAYOUT_BODY"), { async: false }),
            }}
          />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {(
              [
                ["companies", "LAYOUT_LINK_TABLE"],
                ["tickets", "LAYOUT_LINK_KANBAN"],
              ] as const
            ).map(([collection, label]) => (
              <Link
                key={collection}
                to={`/layout/${collection}`}
                data-testid={`examples-link-layout-${collection}`}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
              >
                {t("EXAMPLES", label)}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
        <section
          data-testid="examples-density"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "DENSITY_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "DENSITY_BODY"), { async: false }),
            }}
          />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            <Link
              to="/density/companies"
              data-testid="examples-link-density-companies"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
            >
              {t("EXAMPLES", "DENSITY_LINK_TABLE")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </section>
        <section
          data-testid="examples-header"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "HEADER_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "HEADER_BODY"), { async: false }),
            }}
          />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {(["companies", "boards"] as const).map((c) => (
              <Link
                key={c}
                to={`/header/${c}`}
                data-testid={`examples-link-header-${c}`}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
              >
                {t("EXAMPLES", c === "companies" ? "HEADER_LINK_COMPANIES" : "HEADER_LINK_BOARDS")}
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
        <section
          data-testid="examples-scroll-frame"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "FRAME_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "FRAME_BODY"), { async: false }),
            }}
          />
          <Link
            to="/scroll-frame"
            data-testid="examples-link-scroll-frame"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
          >
            {t("EXAMPLES", "FRAME_LINK")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </section>
        <section
          data-testid="examples-planner"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "PLANNER_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "PLANNER_BODY"), { async: false }),
            }}
          />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            <Link
              to="/planner"
              data-testid="examples-link-planner"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
            >
              {t("EXAMPLES", "PLANNER_LINK")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              to="/planner/dock"
              data-testid="examples-link-planner-dock"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
            >
              {t("EXAMPLES", "PLANNER_DOCK_LINK")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              to="/planner/linked"
              data-testid="examples-link-planner-linked"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
            >
              {t("EXAMPLES", "PLANNER_LINKED_LINK")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </section>
        <section
          data-testid="examples-ui-kit"
          className="mt-6 rounded-lg border border-border bg-surface p-5"
        >
          <h2 className="text-[15px] font-semibold">{t("EXAMPLES", "UI_KIT_TITLE")}</h2>
          <p
            className="udc-prose mt-2 text-[13px] leading-relaxed"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: the example's own dictionary
            dangerouslySetInnerHTML={{
              __html: marked.parseInline(t("EXAMPLES", "UI_KIT_BODY"), { async: false }),
            }}
          />
          <Link
            to="/ui-kit"
            data-testid="examples-link-ui-kit"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
          >
            {t("EXAMPLES", "UI_KIT_LINK")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </section>
      </div>
    </div>
  );
}
