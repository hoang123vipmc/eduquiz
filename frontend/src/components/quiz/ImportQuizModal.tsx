import React, { useState, useEffect } from 'react';
import { X, Upload, FileText, Loader2, Edit3, ArrowLeft, HelpCircle, AlertCircle, Folder, FolderPlus, Plus, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import api from '@/lib/axios';
import { FormatGuideModal } from './FormatGuideModal';
import { FormattedText, cleanOptionPrefix } from './FormattedText';
import { parseQuizText } from '@/lib/utils/quizParser';

interface ImportQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (quiz: any) => void;
}

export function ImportQuizModal({ isOpen, onClose, onSuccess }: ImportQuizModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [coverImage, setCoverImage] = useState('/images/cover-exam.jpg');
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('');
  const [error, setError] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    api.get('/categories')
      .then(({ data }) => {
        if (data?.success || Array.isArray(data)) {
          setCategories(Array.isArray(data) ? data : (data.data || []));
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const handleCreateCategory = async (nameToUse?: string) => {
    const name = (nameToUse || newCatName).trim();
    if (!name) return;
    setCreatingCat(true);
    try {
      const { data } = await api.post('/categories', { name });
      if (data.success && data.data) {
        const created = data.data;
        setCategories((prev) => {
          if (prev.some((c) => c.id === created.id)) return prev;
          return [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
        });
        setCategoryId(created.id);
        setNewCatName('');
        setShowNewCat(false);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Không thể tạo danh mục mới.');
    } finally {
      setCreatingCat(false);
    }
  };

  const parsedQuestions = React.useMemo(() => {
    if (step === 2) return parseQuizText(rawText);
    return [];
  }, [rawText, step]);

  if (!isOpen) return null;

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedImage = e.target.files[0];
      if (!selectedImage.type.startsWith('image/')) {
        setError('Vui lòng chọn file hình ảnh hợp lệ (PNG, JPG, WEBP).');
        return;
      }

      // Đọc hiển thị xem trước tức thì
      const reader = new FileReader();
      reader.onload = () => {
        setCoverImage(reader.result as string);
      };
      reader.readAsDataURL(selectedImage);

      // Tải lên server
      setIsUploadingCover(true);
      const formData = new FormData();
      formData.append('image', selectedImage);
      try {
        const { data } = await api.post('/upload/image', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        if (data.success && data.url) {
          setCoverImage(data.url);
        }
      } catch (err) {
        console.warn('Upload ảnh bìa lên server thất bại, đang dùng dữ liệu ảnh trực tiếp', err);
      } finally {
        setIsUploadingCover(false);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (!selectedFile.name.endsWith('.docx')) {
        setError('Vui lòng chọn file Word (.docx)');
        setFile(null);
        return;
      }
      setFile(selectedFile);
      setError('');
      
      if (!title) {
        setTitle(selectedFile.name.replace('.docx', ''));
      }
    }
  };

  const handleExtractText = async () => {
    if (!title.trim()) {
      setError('Vui lòng nhập tên đề thi');
      return;
    }
    if (!file) {
      setError('Vui lòng chọn file Word (.docx)');
      return;
    }

    setLoading(true);
    setError('');
    setLoadingText('Đang tải file lên...');
    
    // Rotate loading text to keep user engaged since extracting can take a while
    const loadingInterval = setInterval(() => {
      setLoadingText(prev => {
        if (prev === 'Đang tải file lên...') return 'Hệ thống đang đọc dữ liệu...';
        if (prev === 'Hệ thống đang đọc dữ liệu...') return 'Đang xử lý nội dung văn bản...';
        if (prev === 'Đang xử lý nội dung văn bản...') return 'Sắp xong rồi, vui lòng đợi thêm chút...';
        return prev;
      });
    }, 4000);

    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const { data } = await api.post('/quizzes/extract-docx', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      if (data.success) {
        setRawText(data.text);
        setStep(2);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Có lỗi xảy ra khi đọc file Word.');
    } finally {
      clearInterval(loadingInterval);
      setLoading(false);
      setLoadingText('');
    }
  };

  const handleImportText = async () => {
    if (loading) return;
    if (!title.trim()) {
      setError('Vui lòng nhập tên đề thi');
      return;
    }
    if (!rawText.trim()) {
      setError('Nội dung đề thi không được để trống');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data } = await api.post('/quizzes/import-text', {
        title: title,
        text: rawText,
        cover_image: coverImage,
        category_id: categoryId,
        category_name: !categoryId && newCatName.trim() ? newCatName.trim() : undefined,
      });
      
      if (data.success) {
        onSuccess(data.data);
        setTitle('');
        setFile(null);
        setRawText('');
        setCategoryId(null);
        setNewCatName('');
        setStep(1);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Có lỗi xảy ra khi tạo đề thi.');
    } finally {
      setLoading(false);
    }
  };

  const handleManualText = () => {
    if (!title.trim()) {
      setError('Vui lòng nhập tên đề thi trước khi soạn thảo');
      return;
    }
    setFile(null);
    setRawText('');
    setStep(2);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className={cn(
          "bg-card rounded-[20px] shadow-[0_8px_30px_rgba(0,0,0,0.4)] border border-border overflow-hidden flex flex-col w-full transition-all",
          step === 2 ? "h-[90dvh] max-h-[850px] max-w-5xl" : "max-h-[90dvh] max-w-[560px]"
        )}
      >
        
        {/* Header */}
        <div className="h-16 border-b border-border flex items-center justify-center relative shrink-0 bg-secondary/50">
          {step === 2 && (
            <button 
              onClick={() => setStep(1)}
              aria-label="Quay lại bước 1"
              className="absolute left-4 p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors flex items-center gap-1.5 text-sm font-medium pr-3"
              disabled={loading}
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </button>
          )}
          <h2 className="text-foreground font-bold text-lg">
            {step === 1 ? 'Tạo đề thi mới' : 'Xem trước & Chỉnh sửa'}
          </h2>
          <button 
            onClick={onClose}
            aria-label="Đóng"
            className="absolute right-4 p-2 text-muted-foreground hover:text-foreground hover:bg-destructive/15 hover:text-destructive rounded-full transition-colors"
            disabled={loading}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {step === 1 ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Quiz Title</label>
              <input 
                type="text" 
                placeholder="Ví dụ: Đề thi Mạng máy tính, Lập trình Java..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-muted border border-border focus:border-primary text-foreground rounded-xl px-4 py-3 outline-none transition-all placeholder:text-muted-foreground text-sm"
                disabled={loading}
              />
            </div>

            {/* Chọn môn học / Danh mục */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                  <Folder className="w-4 h-4 text-primary" />
                  <span>Môn học / Danh mục</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewCat(!showNewCat)}
                  className="text-xs text-primary hover:underline font-medium flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>{showNewCat ? "Đóng tạo nhanh" : "+ Tạo danh mục mới"}</span>
                </button>
              </div>

              <select
                value={categoryId ?? ""}
                onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
                className="w-full bg-muted border border-border focus:border-primary text-foreground rounded-xl px-4 py-2.5 outline-none transition-all text-sm cursor-pointer"
                disabled={loading}
              >
                <option value="">-- Chưa phân loại / Không chọn --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    📂 {c.name}
                  </option>
                ))}
              </select>

              {/* Inline input tạo nhanh danh mục */}
              {showNewCat && (
                <div className="flex items-center gap-2 p-2.5 bg-primary/5 border border-primary/20 rounded-xl animate-in fade-in duration-200">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCreateCategory();
                      }
                    }}
                    placeholder="Nhập tên môn học / danh mục..."
                    className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    type="button"
                    onClick={() => handleCreateCategory()}
                    disabled={creatingCat || !newCatName.trim()}
                    className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-semibold flex items-center gap-1 disabled:opacity-50 transition-colors shrink-0"
                  >
                    {creatingCat ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                    <span>Tạo & Chọn</span>
                  </button>
                </div>
              )}

              {/* Gợi ý danh mục đại học phổ biến */}
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-500" /> Gợi ý:
                </span>
                {[
                  "Triết học & Khoa học chính trị",
                  "Công nghệ thông tin",
                  "Kinh tế & Quản trị kinh doanh",
                  "Ngoại ngữ & Tiếng Anh",
                  "Pháp luật đại cương",
                  "Toán & Khoa học tự nhiên",
                ].map((sug) => {
                  const matchedCat = categories.find(
                    (c) => c.name.toLowerCase() === sug.toLowerCase()
                  );
                  const isSelected = matchedCat && categoryId === matchedCat.id;
                  return (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => {
                        if (matchedCat) {
                          setCategoryId(matchedCat.id);
                        } else {
                          handleCreateCategory(sug);
                        }
                      }}
                      className={cn(
                        "text-[11px] px-2 py-0.5 rounded-md border transition-all",
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary font-semibold"
                          : "bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground border-border/60"
                      )}
                    >
                      {sug}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chọn ảnh bìa đề thi */}
            <div className="space-y-3 p-3.5 rounded-2xl border border-border/80 bg-secondary/30">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-foreground">Ảnh bìa đề thi</label>
                <span className="text-xs text-muted-foreground">Tải ảnh riêng hoặc dùng mẫu</span>
              </div>

              {/* Upload from Computer & URL */}
              <div className="flex items-center gap-3">
                <div className="w-24 h-16 rounded-xl overflow-hidden border border-border shrink-0 relative bg-muted">
                  <img src={coverImage} alt="Cover Preview" className="w-full h-full object-cover" />
                  {isUploadingCover && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer shadow-2xs transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Tải ảnh từ máy tính</span>
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleCoverFileChange} 
                        className="hidden" 
                      />
                    </label>
                  </div>

                  <input 
                    type="url" 
                    value={coverImage.startsWith('data:') ? '' : coverImage} 
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="Hoặc dán URL ảnh từ internet..."
                    className="w-full bg-background border border-border focus:border-primary text-foreground text-xs rounded-lg px-2.5 py-1.5 outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Default Presets */}
              <div className="pt-1">
                <p className="text-[11px] font-medium text-muted-foreground mb-1.5">
                  Hoặc chọn ảnh chủ đề có sẵn (Lựa chọn mặc định):
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Học phần & Thi cử", url: "/images/cover-exam.jpg" },
                    { label: "Lập trình & CNTT", url: "/images/cover-code.jpg" },
                    { label: "Mạng & Hệ thống", url: "/images/cover-network.jpg" },
                  ].map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setCoverImage(preset.url)}
                      className={cn(
                        "relative rounded-lg overflow-hidden border-2 aspect-video transition-all text-left group",
                        coverImage === preset.url 
                          ? "border-primary ring-2 ring-primary/25 scale-[1.02] shadow-xs" 
                          : "border-border hover:border-primary/50 opacity-70 hover:opacity-100"
                      )}
                    >
                      <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex items-end p-1.5 pointer-events-none">
                        <span className="text-[10px] font-bold text-white line-clamp-1">{preset.label}</span>
                      </div>
                      {coverImage === preset.url && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-bold shadow-xs">
                          ✓
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Tải lên file Word (.docx)</label>
              <div className={cn(
                "relative border-2 border-dashed rounded-xl p-6 sm:p-8 transition-colors flex flex-col items-center justify-center gap-4 text-center cursor-pointer",
                file ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 bg-secondary/40",
                loading && "opacity-50 pointer-events-none"
              )}>
                <input 
                  type="file" 
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileChange}
                  aria-label="Chọn file Word"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  disabled={loading}
                />
                
                {file ? (
                  <>
                    <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-foreground font-semibold text-[15px] line-clamp-1 px-4">{file.name}</p>
                      <p className="text-emerald-600 dark:text-emerald-400 font-medium text-xs mt-1">{(file.size / 1024).toFixed(1)} KB • Sẵn sàng đọc dữ liệu</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-foreground font-semibold text-[15px]">Kéo thả file vào đây hoặc bấm để chọn</p>
                      <p className="text-muted-foreground text-xs mt-1 font-medium">Hỗ trợ định dạng: .docx</p>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-center gap-4">
              <div className="h-px bg-border flex-1"></div>
              <span className="text-[11px] text-muted-foreground uppercase font-mono font-semibold tracking-widest">HOẶC</span>
              <div className="h-px bg-border flex-1"></div>
            </div>

            <button 
              onClick={handleManualText}
              className="w-full py-3 rounded-lg border border-border bg-card text-foreground hover:bg-secondary transition-colors flex items-center justify-center gap-2 text-sm font-medium cursor-pointer"
            >
              <Edit3 className="w-4 h-4" /> Soạn thảo thủ công
            </button>

            <button 
              onClick={() => setShowGuide(true)}
              className="w-full py-2 text-[13px] text-primary hover:text-primary/80 transition-colors flex items-center justify-center gap-1.5 font-medium cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" /> Xem hướng dẫn định dạng
            </button>

            {error && (
              <div className="text-destructive text-sm bg-destructive/10 border border-destructive/20 rounded-lg p-3.5 font-medium">
                {error}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Step 2 Toolbar: Title & Category Selector */}
            <div className="px-3 sm:px-5 py-2.5 bg-muted/40 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground shrink-0">Tên đề:</span>
                <input 
                  type="text" 
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Nhập tên đề thi..."
                  className="bg-card border border-border rounded-lg px-2.5 py-1 text-xs sm:text-sm font-semibold text-foreground flex-1 min-w-0 outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1 shrink-0">
                  <Folder className="w-3.5 h-3.5 text-primary" />
                  <span>Danh mục:</span>
                </span>
                <select
                  value={categoryId ?? ""}
                  onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
                  className="bg-card border border-border text-foreground rounded-lg px-2.5 py-1 text-xs font-medium outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[220px] truncate shadow-2xs"
                >
                  <option value="">-- Chưa phân loại --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-3 sm:p-4 bg-secondary/40 border-b border-border text-xs sm:text-[13px] text-foreground/90 shrink-0 space-y-1">
              <p>
                <strong>Hướng dẫn:</strong> Mỗi câu hỏi cách nhau <strong>1 dòng trống</strong>. Đáp án đúng đánh dấu bằng dấu <strong>*</strong> (ví dụ: <i>*A. Đáp án đúng</i>).
              </p>
              <p className="text-[11px] text-muted-foreground">
                <strong>Hỗ trợ hình ảnh:</strong> Hình ảnh / sơ đồ từ file Word (.docx) được tự động trích xuất. Bạn cũng có thể dán link ảnh dạng <code>[IMAGE: https://...]</code> vào nội dung câu hỏi.
              </p>
            </div>

            {/* Mobile Tab Switcher */}
            <div className="md:hidden flex border-b border-border bg-muted/40 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobileTab('edit')}
                className={cn(
                  "flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all",
                  mobileTab === 'edit' ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                )}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Soạn thảo văn bản</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('preview')}
                className={cn(
                  "flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all",
                  mobileTab === 'preview' ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                )}
              >
                <span>Xem trước</span>
                <span className="px-1.5 py-0.5 bg-primary/10 text-primary rounded-md text-[10px] font-bold">
                  {parsedQuestions.length} câu
                </span>
              </button>
            </div>
            
            <div className="flex-1 flex flex-col md:flex-row min-h-0 relative bg-secondary/40 overflow-y-auto md:overflow-hidden">
              {/* Left Column: Textarea */}
              <div className={cn(
                "w-full md:w-1/2 p-4 md:p-5 flex-col border-b md:border-b-0 md:border-r border-border relative min-h-[300px] md:min-h-0 shrink-0",
                mobileTab === 'edit' ? "flex" : "hidden md:flex"
              )}>
                <textarea 
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Dán hoặc nhập nội dung câu hỏi vào đây..."
                  className="flex-1 w-full bg-card border border-border focus:border-primary text-foreground rounded-xl p-4 md:p-5 outline-none transition-colors resize-none font-mono text-[13px] md:text-sm leading-relaxed"
                  disabled={loading}
                />
                {error && (
                  <div className="absolute bottom-8 left-8 right-8 text-destructive text-sm bg-card border border-destructive/40 rounded-xl p-4 shadow-lg font-medium">
                    {error}
                  </div>
                )}
              </div>

              {/* Right Column: Live Preview */}
              <div className={cn(
                "w-full md:w-1/2 flex-col bg-card min-h-[400px] md:min-h-0 shrink-0",
                mobileTab === 'preview' ? "flex" : "hidden md:flex"
              )}>
                <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b border-border bg-secondary/30 flex items-center justify-between shrink-0">
                  <span className="font-semibold text-foreground text-xs sm:text-sm">Xem trước trực tiếp</span>
                  <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-mono font-semibold rounded-md border border-emerald-500/20 tabular-nums">
                    Đã nhận diện: {parsedQuestions.length} câu
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {parsedQuestions.length === 0 ? (
                    <div className="text-center text-muted-foreground py-10 flex flex-col items-center">
                      <HelpCircle className="w-10 h-10 mb-3 opacity-20" />
                      <p className="text-sm">Chưa nhận diện được câu hỏi nào.<br/>Hãy bắt đầu gõ hoặc dán nội dung ở cột bên trái.</p>
                    </div>
                  ) : parsedQuestions.map((q, idx) => {
                    const hasCorrect = q.options.some(o => o.isCorrect);
                    return (
                      <div key={idx} className={cn("p-4 bg-background border rounded-xl transition-colors", hasCorrect ? "border-border" : "border-amber-500/50")}>
                        <div className="text-sm font-semibold text-foreground mb-3 break-words">
                          <span className="text-primary font-mono mr-2">Câu {idx + 1}:</span>
                          <FormattedText text={q.questionText} />
                        </div>
                        {q.questionImage && (
                          <div className="mb-3 rounded-lg overflow-hidden border border-border bg-card p-2 flex justify-center">
                            <img
                              src={q.questionImage}
                              alt="Ảnh câu hỏi"
                              className="max-h-52 max-w-full rounded-md object-contain"
                            />
                          </div>
                        )}
                        <div className="space-y-2">
                          {q.options.map((opt, oIdx) => (
                            <div 
                              key={oIdx} 
                              className={cn(
                                "text-[13px] px-3 py-2 rounded-lg border",
                                opt.isCorrect 
                                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400 font-medium" 
                                  : "bg-secondary/50 border-border text-muted-foreground"
                              )}
                            >
                              <FormattedText text={cleanOptionPrefix(opt.text)} />
                            </div>
                          ))}
                        </div>
                        {!hasCorrect && (
                          <p className="text-xs text-amber-700 dark:text-amber-400 mt-3 flex items-center gap-1.5 font-medium">
                            <AlertCircle className="w-4 h-4" /> Câu này chưa có đáp án đúng (thiếu dấu *)
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-border flex gap-3 shrink-0 bg-card">
          <button 
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-border font-medium text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
            disabled={loading}
          >
            Hủy
          </button>
          
          {step === 1 ? (
            <button 
              onClick={handleExtractText}
              disabled={loading || !file || !title.trim()}
              className="flex-[2] bg-primary hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground text-primary-foreground font-semibold text-sm py-2.5 rounded-lg transition-colors shadow-2xs flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> {loadingText || 'Đang xử lý...'}</>
              ) : (
                'Tiếp tục'
              )}
            </button>
          ) : (
            <button 
              onClick={handleImportText}
              disabled={loading || !rawText.trim() || !title.trim()}
              className="flex-[2] bg-primary hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground text-primary-foreground font-semibold text-sm py-2.5 rounded-lg transition-colors shadow-2xs flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Đang lưu...</>
              ) : (
                'Lưu đề thi'
              )}
            </button>
          )}
        </div>

      </div>

      <FormatGuideModal 
        isOpen={showGuide} 
        onClose={() => setShowGuide(false)} 
      />
    </div>
  );
}
