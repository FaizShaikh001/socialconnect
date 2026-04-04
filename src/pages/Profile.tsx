import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Loader2, MapPin, Link as LinkIcon, Calendar, MessageSquare } from 'lucide-react';
import { format } from 'date-fns';
import { PostCard } from '../components/PostCard';
import { EditProfileModal } from '../components/EditProfileModal';

export function Profile() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [likedPosts, setLikedPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [activeTab, setActiveTab] = useState<'posts' | 'likes'>('posts');

  const profileId = id || user?.id;
  const isOwnProfile = user?.id === profileId;

  useEffect(() => {
    if (!profileId) return;

    const fetchProfileData = async () => {
      setLoading(true);
      try {
        // Fetch profile
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', profileId)
          .single();

        if (profileError) throw profileError;
        setProfile(profileData);

        // Fetch follower/following counts
        const { count: followers } = await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', profileId);
          
        const { count: following } = await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', profileId);

        setFollowerCount(followers || 0);
        setFollowingCount(following || 0);

        // Check if current user is following this profile
        if (user && !isOwnProfile) {
          const { data: followData } = await supabase
            .from('follows')
            .select('*')
            .eq('follower_id', user.id)
            .eq('following_id', profileId)
            .single();
            
          setIsFollowing(!!followData);
        }

        // Fetch user's posts
        const { data: postsData, error: postsError } = await supabase
          .from('posts')
          .select(`
            *,
            profiles:author_id (username, first_name, last_name, avatar_url)
          `)
          .eq('author_id', profileId)
          .order('created_at', { ascending: false });

        if (postsError) throw postsError;

        // Fetch user's liked posts
        const { data: likedPostsData, error: likedPostsError } = await supabase
          .from('likes')
          .select(`
            post_id,
            posts (*, profiles:author_id (username, first_name, last_name, avatar_url))
          `)
          .eq('user_id', profileId)
          .order('created_at', { ascending: false });

        if (likedPostsError) throw likedPostsError;

        // If logged in, check which posts the current user has liked
        let likedPostIds = new Set<string>();
        if (user) {
          const { data: myLikes } = await supabase
            .from('likes')
            .select('post_id')
            .eq('user_id', user.id);
          likedPostIds = new Set(myLikes?.map(l => l.post_id) || []);
        }
        
        const postsWithLikes = (postsData || []).map(post => ({
          ...post,
          user_has_liked: likedPostIds.has(post.id)
        }));

        const likedPostsFormatted = (likedPostsData || []).map(like => ({
          ...like.posts,
          user_has_liked: likedPostIds.has(like.post_id)
        }));

        setPosts(postsWithLikes);
        setLikedPosts(likedPostsFormatted);
      } catch (error) {
        console.error('Error fetching profile data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchProfileData();
  }, [profileId, user]);

  const handleFollowToggle = async () => {
    if (!user || isOwnProfile) return;
    
    try {
      if (isFollowing) {
        await supabase
          .from('follows')
          .delete()
          .match({ follower_id: user.id, following_id: profileId });
        setFollowerCount(prev => prev - 1);
      } else {
        await supabase
          .from('follows')
          .insert({ follower_id: user.id, following_id: profileId });
        setFollowerCount(prev => prev + 1);
        
        // Create notification
        await supabase.from('notifications').insert({
          user_id: profileId,
          actor_id: user.id,
          type: 'follow'
        });
      }
      setIsFollowing(!isFollowing);
    } catch (error) {
      console.error('Error toggling follow:', error);
    }
  };

  const handleMessage = async () => {
    if (!user || isOwnProfile) return;
    
    try {
      // Check if conversation already exists
      const { data: existingConvs } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', user.id);
        
      const convIds = existingConvs?.map(c => c.conversation_id) || [];
      
      if (convIds.length > 0) {
        const { data: sharedConv } = await supabase
          .from('conversation_participants')
          .select('conversation_id')
          .in('conversation_id', convIds)
          .eq('user_id', profileId)
          .limit(1);
          
        if (sharedConv && sharedConv.length > 0) {
          navigate(`/messages/${sharedConv[0].conversation_id}`);
          return;
        }
      }
      
      // Create new conversation
      const { data: newConv, error: convError } = await supabase
        .from('conversations')
        .insert({})
        .select()
        .single();
        
      if (convError) throw convError;
      
      await supabase
        .from('conversation_participants')
        .insert([
          { conversation_id: newConv.id, user_id: user.id },
          { conversation_id: newConv.id, user_id: profileId }
        ]);
        
      navigate(`/messages/${newConv.id}`);
    } catch (error) {
      console.error('Error creating conversation:', error);
    }
  };

  const handleProfileSave = (updatedProfile: any) => {
    setProfile(updatedProfile);
    setPosts(prevPosts => prevPosts.map(post => ({
      ...post,
      profiles: {
        ...post.profiles,
        first_name: updatedProfile.first_name,
        last_name: updatedProfile.last_name,
        avatar_url: updatedProfile.avatar_url
      }
    })));
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Profile not found.</p>
      </div>
    );
  }

  const displayPosts = activeTab === 'posts' ? posts : likedPosts;

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <div className="bg-white border rounded-xl overflow-hidden mb-6 shadow-sm">
        <div className="h-32 bg-gradient-to-r from-blue-400 to-blue-600"></div>
        <div className="px-6 pb-6 relative">
          <div className="flex justify-between items-end -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full border-4 border-white bg-gray-200 overflow-hidden">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.username} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-3xl text-gray-500 font-bold bg-gray-100">
                  {profile.username?.charAt(0).toUpperCase() || '?'}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              {isOwnProfile ? (
                <button 
                  onClick={() => setIsEditModalOpen(true)}
                  className="px-4 py-1.5 border border-gray-300 rounded-full font-medium text-sm hover:bg-gray-50 transition-colors"
                >
                  Edit Profile
                </button>
              ) : (
                <>
                  <button 
                    onClick={handleMessage}
                    className="p-1.5 border border-gray-300 rounded-full text-gray-700 hover:bg-gray-50 transition-colors"
                    title="Message"
                  >
                    <MessageSquare className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={handleFollowToggle}
                    className={`px-6 py-1.5 rounded-full font-medium text-sm transition-colors ${
                      isFollowing 
                        ? 'border border-gray-300 text-gray-900 hover:bg-red-50 hover:text-red-600 hover:border-red-200' 
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                </>
              )}
            </div>
          </div>
          
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {profile.first_name} {profile.last_name}
            </h1>
            <p className="text-gray-500">@{profile.username}</p>
          </div>

          {profile.bio && (
            <p className="mt-4 text-gray-800">{profile.bio}</p>
          )}

          <div className="mt-4 flex flex-wrap gap-4 text-sm text-gray-500">
            {profile.location && (
              <div className="flex items-center gap-1">
                <MapPin className="w-4 h-4" />
                <span>{profile.location}</span>
              </div>
            )}
            {profile.website && (
              <div className="flex items-center gap-1">
                <LinkIcon className="w-4 h-4" />
                <a href={profile.website} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">
                  {profile.website.replace(/^https?:\/\//, '')}
                </a>
              </div>
            )}
            {profile.created_at && (
              <div className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                <span>Joined {format(new Date(profile.created_at), 'MMMM yyyy')}</span>
              </div>
            )}
          </div>
          
          <div className="mt-6 flex gap-6 text-sm">
            <div className="flex gap-1">
              <span className="font-bold text-gray-900">{followingCount}</span>
              <span className="text-gray-500">Following</span>
            </div>
            <div className="flex gap-1">
              <span className="font-bold text-gray-900">{followerCount}</span>
              <span className="text-gray-500">Followers</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-6 border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('posts')}
            className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'posts'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Posts
          </button>
          <button
            onClick={() => setActiveTab('likes')}
            className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'likes'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Likes
          </button>
        </nav>
      </div>

      <div className="space-y-4">
        {displayPosts.length > 0 ? (
          displayPosts.map(post => (
            <PostCard 
              key={post.id} 
              post={post} 
              onPostUpdated={(updatedPost) => {
                const updateFn = (prev: any[]) => prev.map(p => p.id === updatedPost.id ? { ...p, ...updatedPost } : p);
                setPosts(updateFn);
                setLikedPosts(updateFn);
              }}
              onPostDeleted={(postId) => {
                const filterFn = (prev: any[]) => prev.filter(p => p.id !== postId);
                setPosts(filterFn);
                setLikedPosts(filterFn);
              }}
            />
          ))
        ) : (
          <div className="text-center py-12 bg-white rounded-xl border border-dashed">
            <p className="text-gray-500">No {activeTab} yet.</p>
          </div>
        )}
      </div>

      <EditProfileModal 
        isOpen={isEditModalOpen} 
        onClose={() => setIsEditModalOpen(false)} 
        profile={profile} 
        onSave={handleProfileSave} 
      />
    </div>
  );
}
