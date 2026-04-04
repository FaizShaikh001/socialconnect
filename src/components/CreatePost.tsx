import React, { useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Image as ImageIcon, Loader2, X } from 'lucide-react';

interface CreatePostProps {
  onPostCreated: () => void;
}

export function CreatePost({ onPostCreated }: CreatePostProps) {
  const { user } = useAuth();
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!content.trim() && !imageFile) || !user) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    
    try {
      let image_url = null;
      
      if (imageFile) {
        const fileExt = imageFile.name.split('.').pop();
        const fileName = `${user.id}-${Math.random()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from('post_images')
          .upload(fileName, imageFile);

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from('post_images')
          .getPublicUrl(fileName);
        
        image_url = data.publicUrl;
      }

      const { error } = await supabase
        .from('posts')
        .insert({
          author_id: user.id,
          content: content.trim(),
          image_url
        });

      if (error) throw error;
      
      setContent('');
      removeImage();
      onPostCreated();
    } catch (error: any) {
      console.error('Error creating post:', error);
      setErrorMsg(error.message || 'Failed to create post. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-6 shadow-sm">
      {errorMsg && (
        <div className="mb-4 bg-red-50 text-red-500 p-3 rounded-lg text-sm">
          {errorMsg}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <textarea
          className="w-full resize-none border-none focus:ring-0 p-2 text-gray-800 placeholder-gray-400 text-lg outline-none"
          placeholder="What's on your mind?"
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={280}
        />
        
        {imagePreview && (
          <div className="relative mt-2 mb-4 rounded-xl overflow-hidden border border-gray-200 inline-block">
            <img src={imagePreview} alt="Preview" className="max-h-64 object-contain" />
            <button
              type="button"
              onClick={removeImage}
              className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
          <div className="flex space-x-2">
            <button 
              type="button" 
              onClick={() => fileInputRef.current?.click()}
              className="p-2 text-blue-500 hover:bg-blue-50 rounded-full transition-colors flex items-center justify-center"
              title="Upload Image"
            >
              <ImageIcon className="w-5 h-5" />
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange} 
              accept="image/*" 
              className="hidden" 
            />
          </div>
          <div className="flex items-center space-x-4">
            <span className={`text-sm font-medium ${content.length > 250 ? 'text-red-500' : 'text-gray-400'}`}>
              {content.length}/280
            </span>
            <button
              type="submit"
              disabled={(!content.trim() && !imageFile) || isSubmitting}
              className="bg-blue-600 text-white px-5 py-2 rounded-full font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center transition-colors shadow-sm"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Post
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
