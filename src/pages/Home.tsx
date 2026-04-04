import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { PostCard } from '../components/PostCard';
import { CreatePost } from '../components/CreatePost';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';

export function Home() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPosts = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('posts')
        .select(`
          *,
          profiles:author_id (username, first_name, last_name, avatar_url)
        `)
        .order('created_at', { ascending: false })
        .limit(50);

      if (user) {
        // Fetch users the current user follows
        const { data: follows } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', user.id);
          
        const followedIds = follows?.map(f => f.following_id) || [];
        // Include user's own posts as well
        const authorIds = [...followedIds, user.id];
        
        query = query.in('author_id', authorIds);
      }

      const { data, error } = await query;

      if (error) throw error;

      // If user is logged in, fetch their likes to show liked state
      if (user && data) {
        const { data: likes } = await supabase
          .from('likes')
          .select('post_id')
          .eq('user_id', user.id);
        
        const likedPostIds = new Set(likes?.map(l => l.post_id) || []);
        
        const postsWithLikes = data.map(post => ({
          ...post,
          user_has_liked: likedPostIds.has(post.id)
        }));
        
        setPosts(postsWithLikes);
      } else {
        setPosts(data || []);
      }
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, [user]);

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      {user && <CreatePost onPostCreated={fetchPosts} />}
      
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        </div>
      ) : posts.length > 0 ? (
        <div className="space-y-4">
          {posts.map(post => (
            <PostCard 
              key={post.id} 
              post={post} 
              onPostUpdated={(updatedPost) => {
                setPosts(prev => prev.map(p => p.id === updatedPost.id ? { ...p, ...updatedPost } : p));
              }}
              onPostDeleted={(postId) => {
                setPosts(prev => prev.filter(p => p.id !== postId));
              }}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-white rounded-xl border border-dashed">
          <p className="text-gray-500">No posts yet. Be the first to post!</p>
        </div>
      )}
    </div>
  );
}
