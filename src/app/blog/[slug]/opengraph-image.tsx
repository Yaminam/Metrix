import { ogCard, OG_SIZE } from "@/lib/og-card";
import { getPublishedBlogPost } from "@/lib/blog/service";

export const alt = "MentionIndex blog";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const post = await getPublishedBlogPost(slug);
  return ogCard({
    eyebrow: post?.category ?? "Blog",
    title: post?.title ?? "MentionIndex blog",
    subtitle: post?.description ?? "Practical guides on AI search visibility.",
  });
}
