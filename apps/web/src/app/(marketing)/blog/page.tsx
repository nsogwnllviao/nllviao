import type { Metadata } from "next";
import { BlogList } from "@/components/blog/blog-list";
import { BLOG_PAGE_SIZE, parsePage } from "@/lib/blog-query";
import {
  fallbackBlogList,
  fallbackBlogTags,
  fetchBlogListServer,
  fetchBlogTagsServer,
} from "@/lib/blog-api";
import { blogMessages } from "@/lib/blog-messages";

export const metadata: Metadata = {
  title: blogMessages.blogTitle,
};

interface BlogSearchParams {
  q?: string | string[];
  tag?: string | string[];
  page?: string | string[];
}

// Driven by request-time searchParams (q/tag/page) — never statically prerendered.
export const dynamic = "force-dynamic";

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<BlogSearchParams>;
}) {
  const params = await searchParams;
  const q = first(params.q)?.trim() || undefined;
  const tag = first(params.tag)?.trim() || undefined;
  const page = parsePage(first(params.page));

  let posts = fallbackBlogList().posts;
  let total = posts.length;
  let tags = fallbackBlogTags();
  let loadError = false;

  try {
    const [list, tagList] = await Promise.all([
      fetchBlogListServer({
        limit: BLOG_PAGE_SIZE,
        offset: (page - 1) * BLOG_PAGE_SIZE,
        tag,
        q,
      }),
      fetchBlogTagsServer(),
    ]);

    posts = list.posts;
    total = list.total;
    tags = tagList;
  } catch {
    loadError = true;
  }

  return (
    <BlogList
      initialPosts={posts}
      initialTotal={total}
      initialTags={tags}
      searchParams={{
        ...(q ? { q } : {}),
        ...(tag ? { tag } : {}),
        page: String(page),
      }}
      loadError={loadError}
    />
  );
}
