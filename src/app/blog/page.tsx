import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { LogoMark } from "@/components/brand/logo";
import { Container, Eyebrow, PageHero } from "@/features/marketing/components/landing-ui";
import { getPublishedBlogPosts } from "@/server/blog/service";
import { SITE_URL } from "@/config/site";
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
      <div className="mx-warm flex min-w-0 flex-1 flex-col">
        <LandingHeader />
        <main className="flex-1">
          <PageHero
            eyebrow="Blog"
            title="No posts published yet."
            lede="Field notes on AI search visibility, GEO and AEO are on the way."
            className="!pb-24"
          />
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
      name: "Metrix Blog",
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
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />

      <main className="flex-1">
        <PageHero
          eyebrow="Blog"
          title="How AI assistants decide which brands to name"
          lede="Field notes on AI search visibility, GEO and AEO: what is measurable, what moves the numbers, and what is still guesswork."
          className="!pb-10 md:!pb-12"
        />
        <Container className="pb-20">

          {/* Featured */}
          <Link
            href={`/blog/${featured.slug}`}
            className="mx-ink group relative mt-2 block overflow-hidden rounded-[26px] p-8 sm:p-12"
          >
            <LogoMark className="pointer-events-none absolute -right-10 -bottom-12 hidden h-auto w-[300px] text-[#F05A36] opacity-90 transition-transform duration-500 group-hover:-translate-y-1 md:block" />
            <div className="relative max-w-2xl">
              <Eyebrow tone="dark">{`Featured · ${featured.category}`}</Eyebrow>
              <h2 className="mx-display mt-5 text-[30px] text-white sm:text-[44px]">
                {featured.title}
              </h2>
              <p className="mt-4 text-[16px] leading-relaxed text-white/65">{featured.description}</p>
              <div className="mt-8 flex flex-wrap items-center gap-4 text-[12.5px] text-white/50">
                <span>{formatDate(featured.published)}</span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {featured.readingMinutes} min read
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  Read the guide
                  <ArrowRight className="h-4 w-4 text-[#F05A36] transition-transform group-hover:translate-x-1" />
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
                className="mx-card group flex flex-col p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[var(--mx-lift-shadow)]"
              >
                <span className="text-[11px] font-bold tracking-[0.14em] text-signal-strong uppercase">{post.category}</span>
                <h2 className="mx-title mt-3 text-[20px] text-text">{post.title}</h2>
                <p className="mt-2.5 text-[14px] leading-relaxed text-text-muted">{post.description}</p>
                <div className="mt-auto flex items-center gap-3 pt-5 text-[12px] text-text-faint">
                  <span>{formatDate(post.published)}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {post.readingMinutes} min
                  </span>
                  <ArrowRight className="ml-auto h-4 w-4 text-signal transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
          </div>

          <p className="mt-10 flex items-center gap-2 text-[13px] text-text-muted">
            <BookOpen className="h-4 w-4 text-signal" />
            More guides are in progress. Each one is written from what the product actually measures.
          </p>
        </Container>
      </main>

      <LandingFooter />
    </div>
  );
}
