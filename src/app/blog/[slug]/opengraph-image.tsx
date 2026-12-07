import { ogCard, OG_SIZE } from "@/server/seo/og-card";
import { getPublishedBlogPost } from "@/server/blog/service";

export const alt = "Metrix blog";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const post = await getPublishedBlogPost(slug);
  return ogCard({
    eyebrow: post?.category ?? "Blog",
    title: post?.title ?? "Metrix blog",
    subtitle: post?.description ?? "Practical guides on AI search visibility.",
  });
}
