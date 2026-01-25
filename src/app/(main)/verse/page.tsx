'use client';

import { useState } from 'react';
import { RefreshCw, Share2, Heart, BookOpen, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useVerseOfTheDay } from '@/hooks/useVerse';

// Fallback verse if CloudKit fetch fails
const FALLBACK_VERSE = {
  reference: 'John 3:16',
  text: 'For God so loved the world, that he gave his only Son, that whoever believes in him should not perish but have eternal life.',
  dateKey: new Date().toISOString().split('T')[0],
  generatedAt: new Date(),
};

export default function VerseOfTheDayPage() {
  const { data: verse, isLoading, error, refetch, isRefetching } = useVerseOfTheDay();
  const [isSaved, setIsSaved] = useState(false);

  // Use fetched verse or fallback
  const displayVerse = verse || FALLBACK_VERSE;

  const handleRefresh = () => {
    refetch();
  };

  const handleSave = () => {
    setIsSaved(!isSaved);
    toast({
      title: isSaved ? 'Verse removed' : 'Verse saved',
      description: isSaved
        ? 'Removed from your favorites'
        : `"${displayVerse.reference}" saved to favorites`,
    });
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Verse of the Day - ${displayVerse.reference}`,
          text: `"${displayVerse.text}" - ${displayVerse.reference}`,
        });
        toast({
          title: 'Shared',
          description: 'Verse shared successfully',
        });
      } catch (err) {
        // User cancelled share
        if ((err as Error).name !== 'AbortError') {
          toast({
            title: 'Share failed',
            description: 'Unable to share verse',
            variant: 'destructive',
          });
        }
      }
    } else {
      // Fallback: copy to clipboard
      try {
        await navigator.clipboard.writeText(
          `"${displayVerse.text}" - ${displayVerse.reference}`
        );
        toast({
          title: 'Copied to clipboard',
          description: 'Verse text copied',
        });
      } catch {
        toast({
          title: 'Unable to share',
          description: 'Sharing is not supported in this browser',
          variant: 'destructive',
        });
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Verse of the Day</h1>
        <Button
          variant="outline"
          size="icon"
          onClick={handleRefresh}
          disabled={isLoading || isRefetching}
        >
          <RefreshCw className={`h-4 w-4 ${(isLoading || isRefetching) ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {/* Date */}
      <p className="text-muted-foreground">
        {new Date().toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}
      </p>

      {/* Error state */}
      {error && !verse && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Unable to load today&apos;s verse. Showing a default verse instead.
          </AlertDescription>
        </Alert>
      )}

      {/* Verse Card */}
      <Card className="border-none bg-gradient-to-br from-primary/5 to-primary/10 shadow-lg">
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2 text-primary">
            <BookOpen className="h-5 w-5" />
            {isLoading ? (
              <Skeleton className="h-6 w-32" />
            ) : (
              <span className="text-lg font-semibold">{displayVerse.reference}</span>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : (
            <blockquote className="text-xl leading-relaxed text-foreground/90">
              &ldquo;{displayVerse.text}&rdquo;
            </blockquote>
          )}
        </CardContent>

        <CardFooter className="gap-2 pt-4">
          <Button
            variant="ghost"
            size="sm"
            className="gap-2"
            disabled={isLoading}
            onClick={handleSave}
          >
            <Heart className={`h-4 w-4 ${isSaved ? 'fill-red-500 text-red-500' : ''}`} />
            {isSaved ? 'Saved' : 'Save'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleShare}
            className="gap-2"
            disabled={isLoading}
          >
            <Share2 className="h-4 w-4" />
            Share
          </Button>
        </CardFooter>
      </Card>

      {/* Reflection prompt */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Reflect</h2>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>Take a moment to meditate on today&apos;s verse.</p>
          <ul className="list-inside list-disc space-y-2 text-sm">
            <li>What does this verse teach about God&apos;s character?</li>
            <li>How can you apply this truth to your life today?</li>
            <li>Is there someone you could share this verse with?</li>
          </ul>
        </CardContent>
      </Card>

      {/* Note about sync */}
      <p className="text-center text-xs text-muted-foreground">
        The same verse is shown to all ScriptureAI users each day
      </p>
    </div>
  );
}
