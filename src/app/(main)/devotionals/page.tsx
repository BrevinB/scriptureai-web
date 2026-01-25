'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, CheckCircle2, Heart, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateDevotionalSheet } from '@/components/devotional/CreateDevotionalSheet';
import {
  useDevotionals,
  useSharedCollections,
  useUserMemberships,
  useJoinCollection,
} from '@/hooks/useDevotional';
import { useSubscription } from '@/hooks/useSubscription';
import type { Devotional, SharedDevotionalCollection } from '@/types/models';

export default function DevotionalsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('personal');
  const [showCreateSheet, setShowCreateSheet] = useState(false);

  // Subscription check
  const { isPro, canSaveDevotional, showDevotionalLimitPaywall } = useSubscription();

  // Fetch personal devotionals
  const { data: devotionals = [], isLoading: devotionalsLoading } = useDevotionals();

  // Check if user can create more devotionals
  const canCreateDevotional = isPro || canSaveDevotional(devotionals.length);

  // Handle create button click with paywall check
  const handleCreateClick = () => {
    if (!canCreateDevotional) {
      showDevotionalLimitPaywall();
      return;
    }
    setShowCreateSheet(true);
  };

  // Fetch shared collections and user memberships
  const { data: sharedCollections = [], isLoading: collectionsLoading } = useSharedCollections();
  const { data: userMemberships = [] } = useUserMemberships();
  const joinCollection = useJoinCollection();

  // Filter and sort devotionals (newest first)
  const filteredDevotionals = useMemo(() => {
    let result = [...devotionals];

    // Sort by createdAt descending (newest first)
    result.sort((a, b) => {
      const dateA = a.createdAt instanceof Date ? a.createdAt.getTime() : new Date(a.createdAt).getTime();
      const dateB = b.createdAt instanceof Date ? b.createdAt.getTime() : new Date(b.createdAt).getTime();
      return dateB - dateA;
    });

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (d) =>
          d.title.toLowerCase().includes(query) ||
          d.topic.toLowerCase().includes(query) ||
          d.scripture.toLowerCase().includes(query)
      );
    }

    return result;
  }, [devotionals, searchQuery]);

  // Check if user has joined a collection
  const isCollectionJoined = (collectionId: string) => {
    return userMemberships.some((m) => m.collectionId === collectionId);
  };

  // Calculate collection progress
  const getCollectionProgress = (collection: SharedDevotionalCollection) => {
    // For now, just calculate based on dates
    const start = new Date(collection.startDate);
    const today = new Date();
    const daysSinceStart = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return Math.min(Math.max(daysSinceStart + 1, 1), collection.totalDays);
  };

  const handleJoinCollection = async (collectionId: string) => {
    try {
      await joinCollection.mutateAsync(collectionId);
      const collection = sharedCollections.find((c) => c.id === collectionId);
      toast({
        title: 'Joined collection',
        description: `You've joined "${collection?.title || 'the collection'}"`,
      });
    } catch (error) {
      console.error('Failed to join collection:', error);
      toast({
        title: 'Failed to join collection',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleDevotionalClick = (devotional: Devotional) => {
    router.push(`/devotionals/${devotional.id}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Devotionals</h1>
        <Button size="sm" className="gap-2" onClick={handleCreateClick}>
          <Plus className="h-4 w-4" />
          New
        </Button>
      </div>

      {/* Create Devotional Sheet */}
      <CreateDevotionalSheet open={showCreateSheet} onOpenChange={setShowCreateSheet} />

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="personal">Personal</TabsTrigger>
          <TabsTrigger value="shared">Shared</TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className="mt-4 space-y-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search devotionals..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Devotional list */}
          <ScrollArea className="h-[calc(100vh-380px)]">
            <div className="space-y-3">
              {devotionalsLoading ? (
                // Loading skeletons
                Array.from({ length: 3 }).map((_, i) => (
                  <Card key={i}>
                    <CardHeader className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-5 w-48" />
                          <Skeleton className="h-4 w-32" />
                        </div>
                        <Skeleton className="h-6 w-16" />
                      </div>
                    </CardHeader>
                  </Card>
                ))
              ) : filteredDevotionals.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  {searchQuery ? (
                    <>
                      <p>No devotionals found</p>
                      <p className="text-sm">Try a different search term</p>
                    </>
                  ) : (
                    <>
                      <p>No devotionals yet</p>
                      <p className="text-sm">Create your first devotional to get started</p>
                    </>
                  )}
                </div>
              ) : (
                filteredDevotionals.map((devotional) => (
                  <Card
                    key={devotional.id}
                    className="cursor-pointer transition-colors hover:bg-muted/50"
                    onClick={() => handleDevotionalClick(devotional)}
                  >
                    <CardHeader className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <CardTitle className="truncate text-base">
                              {devotional.title}
                            </CardTitle>
                            {devotional.isCompleted && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />
                            )}
                            {devotional.isFavorite && (
                              <Heart className="h-4 w-4 shrink-0 fill-red-500 text-red-500" />
                            )}
                          </div>
                          <CardDescription className="mt-1">
                            {devotional.scripture}
                          </CardDescription>
                        </div>
                        <Badge variant="secondary">{devotional.topic}</Badge>
                      </div>
                    </CardHeader>
                  </Card>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="shared" className="mt-4 space-y-4">
          {/* Shared collections */}
          <div className="space-y-3">
            {collectionsLoading ? (
              // Loading skeletons
              Array.from({ length: 2 }).map((_, i) => (
                <Card key={i} className="overflow-hidden">
                  <CardHeader className="bg-gradient-to-r from-primary/10 to-primary/5 pb-4">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-64 mt-1" />
                  </CardHeader>
                  <CardContent className="pt-4">
                    <Skeleton className="h-8 w-full" />
                  </CardContent>
                </Card>
              ))
            ) : sharedCollections.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <p>No shared collections available</p>
                <p className="text-sm">Check back later for community devotionals</p>
              </div>
            ) : (
              sharedCollections.map((collection) => {
                const isJoined = isCollectionJoined(collection.id);
                const currentDay = getCollectionProgress(collection);
                const progress = (currentDay / collection.totalDays) * 100;

                return (
                  <Card key={collection.id} className="overflow-hidden">
                    <CardHeader className="bg-gradient-to-r from-primary/10 to-primary/5 pb-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle>{collection.title}</CardTitle>
                          <CardDescription className="mt-1">
                            {collection.collectionDescription}
                          </CardDescription>
                        </div>
                        {collection.isActive && (
                          <Badge className="bg-green-500">Active</Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">
                          Day {currentDay} of {collection.totalDays}
                        </span>
                        {isJoined ? (
                          <Button
                            size="sm"
                            onClick={() => router.push(`/devotionals/shared/${collection.id}`)}
                          >
                            Continue
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleJoinCollection(collection.id)}
                            disabled={joinCollection.isPending}
                          >
                            {joinCollection.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              'Join'
                            )}
                          </Button>
                        )}
                      </div>
                      {/* Progress bar */}
                      <div className="mt-3 h-2 rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-primary transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
