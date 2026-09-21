export const dynamic = "force-dynamic";
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { sendPushNotification } from '@/lib/onesignal-notify';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const article = await prisma.article.findUnique({ where: { id: params?.id ?? '' } });
    if (!article) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(article);
  } catch {
    return NextResponse.json({ error: 'Failed to fetch article' }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    if (body?.isHeroStory) {
      await prisma.article.updateMany({ where: { isHeroStory: true, id: { not: params?.id } }, data: { isHeroStory: false } });
    }

    const existing = await prisma.article.findUnique({ where: { id: params?.id ?? '' } });
    const article = await prisma.article.update({
      where: { id: params?.id ?? '' },
      data: {
        title: body?.title ?? existing?.title,
        content: body?.content ?? existing?.content,
        excerpt: body?.excerpt ?? existing?.excerpt,
        imageUrl: body?.imageUrl ?? existing?.imageUrl,
        category: body?.category ?? existing?.category,
        status: body?.status ?? existing?.status,
        isFeatured: body?.isFeatured ?? existing?.isFeatured,
        isHeroStory: body?.isHeroStory ?? existing?.isHeroStory,
        authorName: body?.authorName ?? existing?.authorName,
        videoUrl: body?.videoUrl ?? existing?.videoUrl,
        videoPosterImage: body?.videoPosterImage ?? existing?.videoPosterImage,
        focalPointX: typeof body?.focalPointX === 'number' ? body.focalPointX : existing?.focalPointX,
        focalPointY: typeof body?.focalPointY === 'number' ? body.focalPointY : existing?.focalPointY,
        galleryImages: body?.galleryImages ?? existing?.galleryImages,
        socialMediaLink: body?.socialMediaLink ?? existing?.socialMediaLink,
        banner1Image: body?.banner1Image ?? existing?.banner1Image,
        banner1Link: body?.banner1Link ?? existing?.banner1Link,
        banner2Image: body?.banner2Image ?? existing?.banner2Image,
        banner2Link: body?.banner2Link ?? existing?.banner2Link,
        banner3Image: body?.banner3Image ?? existing?.banner3Image,
        banner3Link: body?.banner3Link ?? existing?.banner3Link,
        metaTitle: body?.metaTitle ?? existing?.metaTitle,
        metaDescription: body?.metaDescription ?? existing?.metaDescription,
        ogTitle: body?.ogTitle ?? existing?.ogTitle,
        ogDescription: body?.ogDescription ?? existing?.ogDescription,
        noindex: typeof body?.noindex === 'boolean' ? body.noindex : (existing?.noindex ?? false),
        focusKeyword: body?.focusKeyword ?? existing?.focusKeyword,
        secondaryKeywords: body?.secondaryKeywords ?? existing?.secondaryKeywords,
        ...(body?.slug && body.slug !== existing?.slug ? { slug: body.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').replace(/-{2,}/g, '-') } : {}),
        publishedAt: body?.publishedAt ? new Date(body.publishedAt) : (body?.status === 'published' && !existing?.publishedAt ? new Date() : existing?.publishedAt),
      },
    });

    // ── Auto push notification ────────────────────────────────────────────────
    // Fire when the article transitions to "published" for the first time.
    // Condition: new status is "published" AND previous status was NOT "published".
    // This prevents re-sending if an already-published article is edited again.
    const justPublished =
      body?.status === 'published' && existing?.status !== 'published';

    if (justPublished) {
      const slug = article.slug ?? existing?.slug ?? '';
      // Fire-and-forget — do not await; article response must not be delayed
      sendPushNotification({
        title: article.title ?? existing?.title ?? 'New article',
        excerpt: article.excerpt ?? existing?.excerpt,
        url: `/articles/${slug}`,
        imageUrl: article.imageUrl ?? existing?.imageUrl,
        locale: article.locale ?? existing?.locale ?? 'en',
      }).catch((err) => console.error('[OneSignal] Unhandled push error:', err));
    }
    // ─────────────────────────────────────────────────────────────────────────

    return NextResponse.json(article);
  } catch (error: any) {
    console.error('Article update error:', error?.message, error?.code, error?.meta);
    return NextResponse.json({ error: `Failed to update article: ${error?.message ?? 'unknown'}` }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    await prisma.article.delete({ where: { id: params?.id ?? '' } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete article' }, { status: 500 });
  }
}
