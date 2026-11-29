import React, { useState } from 'react';
import { X, Copy, Check, ExternalLink } from 'lucide-react';

interface FormatGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabType = 'Dạng 1 đáp án' | 'Dạng nhiều đáp án' | 'Dạng điền từ' | 'Dạng đọc hiểu';

const EXAMPLES: Record<TabType, string> = {
  'Dạng 1 đáp án': `'Phần 1

When we went back to the bookstore, the bookseller _ the book we wanted.
A. sold
*B. had sold
C. sells
D. has sold`,
  'Dạng nhiều đáp án': `'Phần 2

Chọn các ngôn ngữ lập trình dùng để phát triển Web Frontend:
*A. JavaScript
B. Python
C. C++
*D. TypeScript`,
  'Dạng điền từ': `'Phần 3

Điền vào chỗ trống đoạn mã sau để khai báo một biến hằng số trong JavaScript:
___ PI = 3.14;
*A. const
B. let
C. var
D. function`,
  'Dạng đọc hiểu': `'Phần 4

Đọc đoạn văn sau và trả lời câu hỏi:
"Hà Nội là thủ đô của nước Cộng hòa Xã hội chủ nghĩa Việt Nam, đồng thời cũng là kinh đô của hầu hết các vương triều phong kiến Việt Nam trước đây..."<br />Hỏi: Hà Nội là thủ đô của nước nào?
A. Lào
*B. Việt Nam
C. Campuchia
D. Thái Lan`
};

export function FormatGuideModal({ isOpen, onClose }: FormatGuideModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('Dạng 1 đáp án');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(EXAMPLES[activeTab]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  const tabs: TabType[] = ['Dạng 1 đáp án', 'Dạng nhiều đáp án', 'Dạng điền từ', 'Dạng đọc hiểu'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col text-foreground">
        
        {/* Header */}
        <div className="relative flex items-center justify-center p-5 border-b border-border bg-secondary/30">
          <h2 className="text-xl font-semibold text-foreground">Cấu trúc soạn thảo câu hỏi bằng văn bản</h2>
          <button 
            onClick={onClose}
            aria-label="Đóng"
            className="absolute right-4 p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto max-h-[80vh]">
          
          {/* Phần 1: Quy tắc soạn câu hỏi */}
          <div className="mb-8">
            <h3 className="font-semibold text-foreground mb-3">Quy tắc soạn câu hỏi</h3>
            <ul className="list-disc list-inside space-y-2 text-muted-foreground text-sm">
              <li>Để tạo phần thi mới, viết dấu nháy <code className="bg-muted px-1.5 py-0.5 rounded text-rose-500 font-mono text-xs">'</code> ở đầu dòng.</li>
              <li>Mỗi câu hỏi cách nhau 1 dòng hoặc nhiều dòng.</li>
              <li>Đáp án đúng là đáp án có dấu <code className="bg-muted px-1.5 py-0.5 rounded text-emerald-600 dark:text-emerald-400 font-mono text-xs">*</code> đằng trước.</li>
              <li>Nếu muốn xuống dòng trong câu hỏi hoặc đáp án thì bạn cần bổ sung thêm ký tự <code className="bg-muted px-1.5 py-0.5 rounded text-blue-600 dark:text-blue-400 font-mono text-xs">&lt;br /&gt;</code> tại điểm muốn xuống dòng.</li>
              <li>Nếu câu hỏi sai cấu trúc trên, hệ thống sẽ báo lỗi và câu hỏi không được hiển thị.</li>
            </ul>
          </div>

          {/* Phần 2: Tab Ví dụ & Hướng dẫn */}
          <div>
            <h3 className="font-semibold text-foreground mb-4">Ví dụ và hướng dẫn chi tiết từng loại câu hỏi:</h3>
            
            {/* Tabs */}
            <div className="flex flex-wrap gap-2 mb-4">
              {tabs.map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors border cursor-pointer ${
                    activeTab === tab 
                      ? 'bg-primary text-primary-foreground border-primary shadow-2xs' 
                      : 'bg-card text-muted-foreground border-border hover:bg-secondary hover:text-foreground'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Phần 3: Khung hiển thị Ví dụ */}
            <div className="relative">
              <div className="border border-border rounded-xl p-5 bg-secondary/40">
                <pre className="text-sm font-mono text-foreground whitespace-pre-wrap">
                  {EXAMPLES[activeTab]}
                </pre>
              </div>
              <div className="mt-3 flex justify-end">
                <button 
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Đã chép!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Sao chép mẫu
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="bg-secondary/30 p-4 sm:p-5 border-t border-border space-y-1.5">
          <p className="font-semibold text-foreground text-center text-xs sm:text-sm">
            Hãy sao chép cấu trúc văn bản trên và dán vào phần soạn thảo để xem trước câu hỏi.
          </p>
          <p className="text-center text-xs text-muted-foreground">
            Cần hỗ trợ thêm về định dạng?{' '}
            <span className="inline-flex items-center gap-1 text-primary font-medium">
              Liên hệ quản trị viên
            </span>
          </p>
        </div>

      </div>
    </div>
  );
}
