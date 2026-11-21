"use client";

import { useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BlogPostView, BlogTagView } from "@/lib/blog-contracts";
import { formatBlogDate } from "@/lib/blog-query";
import { blogMessages } from "@/lib/blog-messages";
import {
  BLOG_PAGE_SIZE,
  BLOG_SEARCH_DEBOUNCE_MS,
  buildBlogHref,
  buildBlogQuery,
  parsePage,
  type BlogListSearchParams,
  type BlogQuery,
} from "@/lib/blog-query";

export { formatBlogDate };
export { BLOG_PAGE_SIZE, BLOG_SEARCH_DEBOUNCE_MS, parsePage, buildBlogQuery, buildBlogHref };
export type { BlogListSearchParams, BlogQuery };

export interface BlogListProps {
  initialPosts: BlogPostView[];
  initialTotal: number;
  initialTags: BlogTagView[];
  searchParams: BlogListSearchParams;
  loadError?: boolean;
  basePath?: string;
}

export function BlogList({
  initialPosts,
  initialTotal,
  initialTags,
  searchParams,
  loadError = false,
  basePath = "/blog",
}: BlogListProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeTag = searchParams.tag;
  // On tag pages the tag is already encoded in basePath (/blog/tag/:tag),
  // so it must not be duplicated into the query string.
  const queryTag = basePath === "/blog" ? activeTag : undefined;
  const initialQuery = searchParams.q ?? "";
  const page = parsePage(searchParams.page);
  const totalPages = Math.max(1, Math.ceil(initialTotal / BLOG_PAGE_SIZE));

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function pushSearch(nextQuery: string): void {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      const trimmed = nextQuery.trim();

      startTransition(() => {
        router.push(
          buildBlogHref(basePath, {
            q: trimmed ? trimmed : undefined,
            tag: queryTag,
            page: 1,
          }),
        );
      });
    }, BLOG_SEARCH_DEBOUNCE_MS);
  }

  return (
    <section className="space-y-6" aria-labelledby="blog-heading">
      <div className="space-y-2">
        <h1 id="blog-heading" className="text-3xl font-black tracking-tight text-ink">
          {blogMessages.blogTitle}
        </h1>
        <p className="max-w-2xl text-sm leading-8 text-muted">
          {blogMessages.blogLead}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="blog-search" className="sr-only">
          {blogMessages.blogSearchLabel}
        </label>
        <input
          id="blog-search"
          key={initialQuery}
          type="search"
          defaultValue={initialQuery}
          placeholder={blogMessages.blogSearchPlaceholder}
          aria-label={blogMessages.blogSearchLabel}
          onChange={(event) => {
            pushSearch(event.target.value);
          }}
          className="w-full rounded-2xl border border-line bg-paper px-4 py-2.5 text-sm text-ink shadow-card placeholder:text-muted focus:outline-2 focus:outline-mint-700"
        />
      </div>

      {initialTags.length > 0 ? (
        <nav aria-label={blogMessages.blogTagsLabel} className="flex flex-wrap gap-2">
          <Link
            href="/blog"
            aria-current={activeTag ? undefined : "page"}
            className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTag
                ? "border border-line bg-paper text-muted hover:text-ink"
                : "bg-ink text-paper"
            }`}
          >
            {blogMessages.blogTagAll}
          </Link>
          {initialTags.map((tag) => {
            const isActive = tag.slug === activeTag;

            return (
              <Link
                key={tag.slug}
                href={`/blog/tag/${encodeURIComponent(tag.slug)}`}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-ink text-paper"
                    : "border border-line bg-paper text-muted hover:text-ink"
                }`}
              >
                {tag.name}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {isPending ? (
        <p role="status" className="text-sm text-muted">
          {blogMessages.blogLoading}
        </p>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-5 shadow-card sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm leading-7 text-ink">{blogMessages.blogLoadError}</p>
          <button
            type="button"
            onClick={() => {
              router.refresh();
            }}
            className="btn-primary px-4 py-2 text-xs"
          >
            {blogMessages.blogRetry}
          </button>
        </div>
      ) : null}

      {initialPosts.length === 0 && !loadError && !isPending ? (
        <p className="rounded-2xl border border-line bg-paper p-5 text-sm leading-7 text-muted shadow-card">
          {blogMessages.blogEmpty}
        </p>
      ) : null}

      <ul className="space-y-4">
        {initialPosts.map((post) => (
          <li
            key={post.slug}
            className="rounded-2xl border border-line bg-paper p-5 shadow-card"
          >
            <article className="space-y-3">
              <h2 className="text-lg font-bold text-ink">
                <Link href={`/blog/${post.slug}`} className="hover:text-mint-700">
                  {post.title}
                </Link>
              </h2>
              {post.excerpt ? (
                <p className="text-sm leading-7 text-muted">{post.excerpt}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
                {post.publishedAt ? (
                  <time
                    dateTime={post.publishedAt}
                    aria-label={blogMessages.blogPublishedAt}
                  >
                    {formatBlogDate(post.publishedAt)}
                  </time>
                ) : null}
                {post.authorName ? <span>{post.authorName}</span> : null}
                {post.tags.length > 0 ? (
                  <span className="inline-flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <Link
                        key={tag.slug}
                        href={`/blog/tag/${encodeURIComponent(tag.slug)}`}
                        className="rounded-full border border-line px-2.5 py-0.5 font-semibold hover:text-ink"
                      >
                        {tag.name}
                      </Link>
                    ))}
                  </span>
                ) : null}
              </div>
              <Link
                href={`/blog/${post.slug}`}
                className="inline-flex text-sm font-semibold text-mint-700 hover:underline"
              >
                {blogMessages.blogReadMore}
              </Link>
            </article>
          </li>
        ))}
      </ul>

      {totalPages > 1 ? (
        <nav
          aria-label={blogMessages.blogTitle}
          className="flex items-center justify-between gap-3"
        >
          {page > 1 ? (
            <Link
              href={buildBlogHref(basePath, {
                q: searchParams.q,
                tag: queryTag,
                page: page - 1,
              })}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {`‹ ${page - 1}`}
            </Link>
          ) : (
            <span />
          )}
          <p className="text-xs text-muted">
            {`${page.toLocaleString("fa-IR")} / ${totalPages.toLocaleString("fa-IR")}`}
          </p>
          {page < totalPages ? (
            <Link
              href={buildBlogHref(basePath, {
                q: searchParams.q,
                tag: queryTag,
                page: page + 1,
              })}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {`${page + 1} ›`}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}
