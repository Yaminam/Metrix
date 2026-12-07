import { jsonLdString } from "@/lib/jsonld";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, ChevronRight, Clock, Sparkles } from "lucide-react";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container } from "@/components/landing/landing-ui";
import { sectionId } from "@/lib/blog-content";
import { BlogSectionView } from "@/components/blog/section-view";
import { getPublishedBlogPost } from "@/lib/blog/service";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { authorJsonLd, blogAuthor, blogReviewer, reviewerJsonLd } from "@/lib/blog/author";

// Search results show about 60 characters of a title. Posts skip the site suffix and
// lose a trailing parenthetical, but are never hard-cut: a literal "..." in <title>
// shows up in results and hides the end of the title from search engines, while a
// full title is still indexed whole when the results page shortens it for display.
function seoTitle(title: string) {
  return title.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const post = await getPublishedBlogPost(slug);
  if (!post) return {};
  const url = `${SITE_URL}/blog/${post.slug}`;
  return {
    title: { absolute: seoTitle(post.title) },
    description: post.description,
    keywords: post.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "en_IN",
      images: [{ url: `${url}/opengraph-image`, width: 1200, height: 630 }],
      url,
      title: post.title,
      description: post.description,
      publishedTime: post.published,
      modifiedTime: post.updated,
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.description },
  };
}

const CATEGORY_COLOR: Record<string, string> = {
  Fundamentals: "var(--color-engine-gemini)",
  Strategy: "var(--color-engine-grok)",
  Playbook: "var(--color-engine-perplexity)",
  Measurement: "var(--color-engine-chatgpt)",
};

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function BlogPostPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const post = await getPublishedBlogPost(slug);
  if (!post) notFound();

  const url = `${SITE_URL}/blog/${post.slug}`;
  const accent = CATEGORY_COLOR[post.category];
  const author = blogAuthor();
  const reviewer = blogReviewer();

  // Structured data: the article itself, its FAQs, and the breadcrumb trail.
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description,
      datePublished: post.published,
      dateModified: post.updated,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      author: authorJsonLd(author),
      ...reviewerJsonLd(reviewer),
      publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.svg` } },
      image: [`${SITE_URL}/opengraph-image`],
      inLanguage: "en",
      keywords: post.keywords.join(", "),
      articleSection: post.category,
      wordCount: post.sections.reduce((n, s) => n + s.answer.split(/\s+/).length + (s.body ?? []).join(" ").split(/\s+/).length, 0),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: post.faq.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />

      <main className="flex-1 pt-28 pb-16 md:pt-32">
        <Container>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-text-faint">
            <Link href="/" className="transition-colors hover:text-text">
              Home
            </Link>
            <ChevronRight className="h-3 w-3" />
            <Link href="/blog" className="transition-colors hover:text-text">
              Blog
            </Link>
            <ChevronRight className="h-3 w-3" />
            <span className="truncate text-text-muted">{post.category}</span>
          </nav>

          <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-14">
            <article className="min-w-0">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.12em] uppercase"
                style={{ backgroundColor: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }}
              >
                {post.category}
              </span>

              <h1 className="mt-4 max-w-3xl text-[30px] leading-[1.08] font-bold tracking-[-0.035em] text-balance text-text sm:text-[40px]">
                {post.title}
              </h1>

              <p className="mt-4 text-[13px] text-text-muted">
                By{" "}
                {author.url && author.isPerson ? (
                  <a href={author.url} rel="author" className="font-medium text-text underline-offset-4 hover:underline">
                    {author.name}
                  </a>
                ) : (
                  <span className="font-medium text-text">{author.name}</span>
                )}
                {author.title && <span>, {author.title}</span>}
                {reviewer && (
                  <>
                    <span className="text-text-faint"> · </span>
                    <span>
                      Reviewed by <span className="font-medium text-text">{reviewer}</span>
                    </span>
                  </>
                )}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-text-muted">
                <span>Published {formatDate(post.published)}</span>
                <span className="text-text-faint">·</span>
                <span>Updated {formatDate(post.updated)}</span>
                <span className="text-text-faint">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {post.readingMinutes} min read
                </span>
              </div>

              {/* Answer box: the paragraph assistants are most likely to quote */}
              <div
                className="mt-7 rounded-2xl border p-5"
                style={{ borderColor: `color-mix(in srgb, ${accent} 30%, transparent)`, backgroundColor: `color-mix(in srgb, ${accent} 6%, transparent)` }}
              >
                <p className="flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.14em] uppercase" style={{ color: accent }}>
                  <Sparkles className="h-3.5 w-3.5" />
                  In short
                </p>
                <p className="mt-2.5 text-[15.5px] leading-relaxed text-text">{post.inShort}</p>
              </div>

              {/* Sections */}
              <div className="mt-10 space-y-10">
                {post.sections.map((section) => (
                  <BlogSectionView key={section.heading} section={section} accent={accent} />
                ))}
              </div>

              {/* Takeaways */}
              <div className="mt-12 surface-panel p-5">
                <h2 className="text-[15px] font-semibold text-text">Key takeaways</h2>
                <ul className="mt-3 space-y-2.5">
                  {post.takeaways.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[14px] leading-relaxed text-text-muted">
                      <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full" style={{ backgroundColor: accent }}>
                        <Check className="h-2.5 w-2.5 text-white" strokeWidth={3.5} />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* FAQ: plain details elements so crawlers read the answers without JS */}
              <section id="faq" className="mt-12 scroll-mt-28">
                <h2 className="text-[21px] font-bold tracking-[-0.02em] text-text sm:text-[24px]">Frequently asked questions</h2>
                <div className="mt-4 divide-y divide-line border-y border-line">
                  {post.faq.map((item) => (
                    <details key={item.q} className="group py-4">
                      <summary className="flex cursor-pointer list-none items-center gap-3 text-[15px] font-medium text-text marker:hidden">
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-text-faint transition-transform duration-200 group-open:rotate-90"
                          style={{ color: accent }}
                        />
                        {item.q}
                      </summary>
                      <p className="mt-2.5 ml-7 text-[14px] leading-relaxed text-text-muted">{item.a}</p>
                    </details>
                  ))}
                </div>
              </section>

              {/* CTA */}
              <div className="relative mt-12 overflow-hidden rounded-2xl bg-ink p-6 text-white sm:p-8">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 opacity-50 blur-[80px]"
                  style={{
                    backgroundImage: `radial-gradient(45% 70% at 10% 0%, ${accent}, transparent 60%), radial-gradient(40% 60% at 90% 40%, var(--color-engine-grok), transparent 60%)`,
                  }}
                />
                <div className="relative flex flex-wrap items-center justify-between gap-5">
                  <div className="max-w-md">
                    <h2 className="text-[20px] leading-snug font-bold tracking-[-0.02em] sm:text-[24px]">
                      See what AI says about your brand
                    </h2>
                    <p className="mt-2 text-[14px] leading-relaxed text-white/60">
                      Add one domain and get your first visibility report across five assistants. Free to start, no card required.
                    </p>
                  </div>
                  <Link
                    href="/signup"
                    className="group inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-ink transition-transform active:scale-[0.98]"
                  >
                    Start free
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>

              {/* Related */}
              <div className="mt-10">
                <h2 className="text-[13px] font-semibold tracking-[0.14em] text-text-faint uppercase">Keep reading</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {post.related.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="group flex items-start gap-2 rounded-xl border border-line bg-paper p-4 transition-colors hover:border-text-faint/50"
                    >
                      <span className="min-w-0 flex-1 text-[13.5px] font-medium text-text">{link.label}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-text-faint transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </Link>
                  ))}
                </div>
              </div>
            </article>

            {/* Table of contents */}
            <aside className="hidden lg:block">
              <div className="sticky top-28">
                <p className="text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">On this page</p>
                <nav className="mt-3 space-y-1 border-l border-line">
                  {post.sections.map((section) => (
                    <a
                      key={section.heading}
                      href={`#${sectionId(section.heading)}`}
                      className="-ml-px block border-l-2 border-transparent py-1.5 pl-3 text-[13px] leading-snug text-text-muted transition-colors hover:border-text-faint hover:text-text"
                    >
                      {section.heading}
                    </a>
                  ))}
                  <a
                    href="#faq"
                    className="-ml-px block border-l-2 border-transparent py-1.5 pl-3 text-[13px] text-text-muted transition-colors hover:border-text-faint hover:text-text"
                  >
                    Frequently asked questions
                  </a>
                </nav>

                <div className="mt-6 rounded-xl border border-line bg-paper p-4">
                  <p className="text-[13px] font-semibold text-text">Track your own numbers</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-text-muted">
                    Run these questions against five assistants and see where you stand.
                  </p>
                  <Link href="/signup" className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold" style={{ color: accent }}>
                    Start free
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </Container>
      </main>

      <LandingFooter />
    </div>
  );
}
