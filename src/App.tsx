import React from 'react';
import { Analytics } from '@vercel/analytics/react';

export default function App() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
      <div className="container mx-auto px-4 py-16">
        <div className="text-center">
          <h1 className="text-5xl font-bold text-slate-900 dark:text-white mb-6">
            David@.com
          </h1>
          <h2 className="text-2xl text-slate-700 dark:text-slate-300 mb-4">
            منصة تعلم الإنجليزية مجاناً والبرمجة وتطوير الويب
          </h2>
          <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
            تعلّم اللغة الإنجليزية مجاناً عبر 6 مستويات متدرجة، واحترف البرمجة وتطوير الويب
          </p>
        </div>

        <div className="mt-16 grid gap-8 md:grid-cols-2 lg:grid-cols-3 max-w-6xl mx-auto">
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg p-6 hover:shadow-xl transition-shadow">
            <h3 className="text-xl font-semibold text-blue-600 dark:text-blue-400 mb-3">
              مسار اللغة الإنجليزية
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              6 مستويات متدرجة من الصفر مع نطق صوتي وامتحانات - مجاناً بالكامل
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg p-6 hover:shadow-xl transition-shadow">
            <h3 className="text-xl font-semibold text-purple-600 dark:text-purple-400 mb-3">
              تطوير الويب
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              تعلم HTML, CSS, JavaScript وبناء مواقع متجاوبة وتفاعلية
            </p>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg p-6 hover:shadow-xl transition-shadow">
            <h3 className="text-xl font-semibold text-green-600 dark:text-green-400 mb-3">
              البرمجة الشاملة
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              Python, JavaScript, C++, أمن الشبكات، وLinux مع شهادات إلكترونية
            </p>
          </div>
        </div>
      </div>
      <Analytics />
    </div>
  );
}
