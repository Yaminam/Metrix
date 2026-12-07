import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Eyebrow } from "@/components/landing/landing-ui";
import { getPublishedBlogPosts } from "@/lib/blog/service";
import { SITE_URL } from "@/lib/site";
import { breadcrumbNode, graph, ORG_ID, organizationNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Blog: AI search visibility, GEO and AEO",
  description:
    "Practical guides on AI search visibility: how assistants pick brands, how to earn citations and how to measure share of voice across the major AI engines.",
  alternates: { canonical: `${SITE_URL}/blog` },
  openGraph: {
    title: "Blog: AI search visibility, GEO and AEO",
    description: "Practical guides on measuring and improving how AI assistants talk about your brand.",
    url: `${SITE_URL}/blog`,
    type: "website",
    locale: "en_IN",
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
};

const CATEGORY_COLOR: Record<string, string> = {
  Fundamentals: "var(--color-engine-gemini)",
  Strategy: "var(--color-engine-grok)",
  Playbook: "var(--color-engine-perplexity)",
  Measurement: "var(--color-engine-chatgpt)",
};

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function BlogPage() {
  const posts = await getPublishedBlogPosts();

  if (posts.length === 0) {
    return (
      <div className="flex min-w-0 flex-1 flex-col bg-canvas">
        <LandingHeader />
        <main className="flex-1 pt-28 pb-16 md:pt-32">
          <Container>
            <Eyebrow accent="blue">Blog</Eyebrow>
            <h1 className="mt-3 text-[32px] font-bold tracking-[-0.035em] text-text">No posts published yet.</h1>
          </Container>
        </main>
        <LandingFooter />
      </div>
    );
  }

  const [featured, ...rest] = posts;

  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    {
      "@type": "Blog",
      "@id": `${SITE_URL}/blog#blog`,
      name: "MentionIndex Blog",
      url: `${SITE_URL}/blog`,
      description: metadata.description,
      publisher: { "@id": ORG_ID },
      inLanguage: "en",
      blogPost: posts.map((post) => ({
        "@type": "BlogPosting",
        headline: post.title,
        description: post.description,
        datePublished: post.published,
        dateModified: post.updated,
        url: `${SITE_URL}/blog/${post.slug}`,
        keywords: post.keywords.join(", "),
        author: { "@id": ORG_ID },
      })),
    },
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
    ]),
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />

      <main className="flex-1 pt-28 pb-16 md:pt-32">
        <Container>
          <Eyebrow accent="blue">Blog</Eyebrow>
          <h1 className="mt-3 max-w-2xl text-[32px] leading-[1.06] font-bold tracking-[-0.035em] text-balance text-text sm:text-[42px]">
            How AI assistants decide which brands to name
          </h1>
          <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-text-muted">
            Field notes on AI search visibility, GEO and AEO: what is measurable, what moves the numbers, and what is still
            guesswork.
          </p>

          {/* Featured */}
          <Link
            href={`/blog/${featured.slug}`}
            className="group relative mt-10 block overflow-hidden rounded-[24px] bg-ink p-8 text-white sm:p-10"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-50 blur-[90px]"
              style={{
                backgroundImage: `radial-gradient(40% 60% at 10% 0%, var(--color-engine-gemini), transparent 60%), radial-gradient(40% 60% at 90% 30%, var(--color-engine-grok), transparent 60%)`,
              }}
            />
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10.5px] font-semibold tracking-[0.14em] text-white/75 uppercase backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CATEGORY_COLOR[featured.category] }} />
                {featured.category}
              </span>
              <h2 className="mt-4 text-[26px] leading-[1.1] font-bold tracking-[-0.03em] text-balance sm:text-[34px]">
                {featured.title}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-white/60">{featured.description}</p>
              <div className="mt-6 flex flex-wrap items-center gap-4 text-[12.5px] text-white/45">
                <span>{formatDate(featured.published)}</span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {featured.readingMinutes} min read
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  Read the guide
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </div>
          </Link>

          {/* Rest */}
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {rest.map((post) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="group flex flex-col surface-panel p-5 transition-all duration-200 hover:-translate-y-1 hover:border-text-faint/50 hover:shadow-[0_18px_40px_-30px_rgba(29,29,31,0.5)]"
              >
                <span
                  className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.12em] uppercase"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${CATEGORY_COLOR[post.category]} 12%, transparent)`,
                    color: CATEGORY_COLOR[post.category],
                  }}
                >
                  {post.category}
                </span>
                <h2 className="mt-3.5 text-[17px] leading-snug font-semibold tracking-tight text-text">{post.title}</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-text-muted">{post.description}</p>
                <div className="mt-auto flex items-center gap-3 pt-5 text-[12px] text-text-faint">
                  <span>{formatDate(post.published)}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {post.readingMinutes} min
                  </span>
                  <ArrowRight className="ml-auto h-4 w-4 text-text-muted transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>

          <p className="mt-10 flex items-center gap-2 text-[13px] text-text-muted">
            <BookOpen className="h-4 w-4 text-text-faint" />
            More guides are in progress. Each one is written from what the product actually measures.
          </p>
        </Container>
      </main>

      <LandingFooter />
    </div>
  );
}
