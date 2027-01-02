// From the published policy page (bahaa.qzz.io/nuqta/privacy/, nuqta-site.zip, Dec 17), with the crash
// report and update section added Dec 24 (audit #2), the device code Dec 27 (1.2.0), and the sheet
// export Jan 2. The page doesn't have these yet: Zaki brings it in line before Nuqta goes on Google
// Play (spec 016, Clarifications). After that, change the page and this file together.
// Links are written [text](url).
import type { PrivacyPolicy } from './privacyPolicyTypes';

export const PRIVACY_POLICY: Record<'ar' | 'en', PrivacyPolicy> = {
  ar: {
    title: 'سياسة الخصوصية لتطبيق نُقْطَة',
    effective: 'تاريخ السريان: 2 يناير 2027',
    intro: [
      {
        kind: 'p',
        text: 'توضح هذه السياسة كيف يتعامل تطبيق نُقْطَة (Nuqta، واسم حزمته على أندرويد com.nuqta.app)، من تطوير Bahaa Youssof («نحن»)، مع بياناتك. نُقْطَة دفتر لتسجيل النقوط: من أعطاك كم في مناسباتك، وكم أعطيت أنت في مناسباتهم.',
      },
    ],
    sections: [
      {
        heading: 'باختصار',
        blocks: [
          {
            kind: 'list',
            items: [
              'دفترك محفوظ على موبايلك. ليس لدينا أي خوادم، ولا يصلنا دفترك ولا بيانات حسابك على Google. ما قد يصلنا ثلاثة أشياء فقط: رسالة تختار أنت إرسالها لنا من صفحة التواصل في التطبيق، وتقرير تقني قصير إذا حدث خطأ في التطبيق، وإشارة عند فتحه فيها إصدار التطبيق ورمز يمثّل موبايلك لنعرف عدد الأجهزة.',
              'إذا ربطت Google Drive، يحفظ التطبيق نسخًا من دفترك في مجلد اسمه «Nuqta» داخل Google Drive الخاص بك. المجلد ظاهر لك في Drive، ولا يكتب التطبيق في أي مكان غيره في Drive. لا نستطيع نحن الاطلاع عليه.',
              'لا يحتوي نُقْطَة على إعلانات، ولا يتتبع ما تفعله داخل التطبيق. تفاصيل ما يُرسله عن الأعطال والتحديثات في قسم «تقارير الأعطال والتحديثات».',
              'يمكنك حذف حسابك وكل بياناتك في أي وقت من «حذف الحساب» في آخر الإعدادات.',
            ],
          },
        ],
      },
      {
        heading: 'البيانات المحفوظة على موبايلك',
        blocks: [
          {
            kind: 'list',
            items: [
              'الأشخاص الذين تضيفهم: الاسم، ورقم الهاتف وصلة القرابة والملاحظات إن أدخلتها.',
              'المناسبات: العنوان والتاريخ والملاحظات.',
              'المعاملات: الشخص والمناسبة، وهل المبلغ دخل أم خرج، والمبلغ والتاريخ والملاحظة.',
              'إعداداتك: الاسم الذي يحيّيك به التطبيق، والعملة، واللغة، والمظهر.',
              'إذا ربطت حساب Google: البريد الإلكتروني للحساب، والاسم، ورابط الصورة الشخصية، ووقت آخر نسخة احتياطية.',
              'معرّف عشوائي يُنشأ لهذا التثبيت، للتمييز بين النسخ الاحتياطية القادمة من أجهزة مختلفة. لا يرتبط بهويتك ولا بعتاد موبايلك.',
            ],
          },
          {
            kind: 'p',
            text: 'تبقى هذه البيانات على الموبايل. يستبعد التطبيق دفتره من النسخ الاحتياطي التلقائي في أندرويد ومن النقل بين الأجهزة، فلا يخرج من الموبايل إلا بطريقتين، وكلتاهما بيدك: النسخ الاحتياطي على Google Drive داخل التطبيق، إذا فعّلته، وملف تحفظه أو ترسله بنفسك.',
          },
          {
            kind: 'p',
            text: 'لا يقرأ نُقْطَة جهات الاتصال أو الموقع أو الصور أو الكاميرا أو الميكروفون أو بيانات التطبيقات الأخرى، إلا صورًا تختارها أنت لترفقها برسالة دعم. أرقام الهواتف هي فقط ما تكتبه بنفسك. عند الضغط على زر الاتصال لشخص ما، يفتح التطبيق شاشة الاتصال في موبايلك بالرقم، ولا يُجري المكالمة بنفسه.',
          },
        ],
      },
      {
        heading: 'النسخ الاحتياطي على Google Drive (اختياري)',
        blocks: [
          {
            kind: 'p',
            text: 'يمكنك استخدام نُقْطَة دون ربط أي حساب. إذا اخترت ربط حساب Google، تعرض لك Google ما يطلبه التطبيق:',
          },
          {
            kind: 'table',
            headers: ['الصلاحية', 'لماذا يطلبها نُقْطَة'],
            rows: [
              [
                'drive.file',
                'لإنشاء مجلد «Nuqta» في Drive، وحفظ ملفات النسخ الاحتياطية فيه وعرضها واسترجاعها وحذفها. لا يصل نُقْطَة إلا للملفات التي أنشأها بنفسه، ولا يستطيع رؤية أو تعديل أي ملف آخر في Drive.',
              ],
              ['userinfo.email', 'لعرض حساب Google الذي تُحفظ عليه النسخ.'],
              ['userinfo.profile', 'لعرض اسمك وصورتك من Google في شاشة الحساب والشاشة الرئيسية.'],
            ],
          },
          {
            kind: 'list',
            items: [
              'كل نسخة احتياطية هي نسخة كاملة من دفترك (البيانات المذكورة أعلاه)، ومعها بيانات وصفية يحفظها Drive مع الملف: إصدار التطبيق، وإصدار صيغة النسخة، ووقت إنشائها، والمعرّف العشوائي للتثبيت، وعدد الأشخاص والمناسبات والمعاملات.',
              'ينشئ التطبيق نسخة عندما تضغط «احفظ بياناتك»، وتلقائيًا عند الخروج من التطبيق إذا تغيّر شيء (مرة كل 15 دقيقة على الأكثر). يحتفظ بآخر 3 نسخ ويحذف الأقدم منها.',
              'تنتقل النسخ عبر اتصال HTTPS مشفّر مباشرة بين موبايلك وGoogle، وتحفظها Google وفق سياسة الخصوصية والحماية الخاصة بها. لا يضيف نُقْطَة تشفيرًا خاصًا به إلى النسخ، لذا يستطيع من يدخل إلى حساب Google الخاص بك قراءتها. احمِ حسابك بكلمة مرور قوية والتحقق بخطوتين.',
              'إذن الوصول الذي تمنحه Google يبقى في ذاكرة التطبيق فقط طوال الحاجة إليه، ولا يخزّنه التطبيق. يُحفظ اسمك وبريدك ورابط صورتك على الموبايل فقط لعرضها داخل التطبيق.',
              'لا يحصل أحد آخر على هذه البيانات: لا تُرسل إلينا، ولا تُباع، ولا تُستخدم للإعلانات أو لتقييم الجدارة الائتمانية، ولا يقرأها أي إنسان.',
            ],
          },
          {
            kind: 'p',
            text: 'بيان بيانات Google: يلتزم نُقْطَة، في استخدامه للمعلومات التي يتلقاها من Google APIs ونقلها إلى أي تطبيق آخر، بسياسة بيانات المستخدمين لخدمات Google API ([Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy))، بما في ذلك متطلبات الاستخدام المحدود (Limited Use).',
          },
        ],
      },
      {
        heading: 'مشاركة البيانات',
        blocks: [
          {
            kind: 'p',
            text: 'بيانات دفترك لا تصل إلينا أصلًا، ولا نبيع أي بيانات ولا نؤجرها ولا ننقلها لأحد، بما فيها رسائل التواصل. يتصل التطبيق بخدمة Google فقط بعد أن تربط حسابك، لإجراء النسخ الاحتياطي الذي طلبته وعرض اسم حسابك وصورته. ويتصل بخدمات Sentry وExpo وGitHub للأعطال والتحديثات وعدّ الأجهزة فقط، كما هو موضح في القسم التالي.',
          },
          {
            kind: 'p',
            text: 'عندما تستخدم «تصدير الشيت»، ينشئ التطبيق على موبايلك ملف Excel فيه الأشخاص وأرقام هواتفهم، والمعاملات، والمناسبات، والملاحظات، ويحفظه في المجلد الذي تختاره. الملف غير محمي بكلمة مرور، فيستطيع قراءته كل من يمكنه فتحه. وإذا ضغطت «شارك»، يذهب إلى التطبيق الذي تختاره ويخضع لسياسة الخصوصية الخاصة به. لا يصل إلينا هذا الملف.',
          },
        ],
      },
      {
        heading: 'تقارير الأعطال والتحديثات',
        blocks: [
          {
            kind: 'list',
            items: [
              'إذا توقف التطبيق أو حدث فيه خطأ غير متوقع، يرسل تقريرًا تقنيًا إلى Sentry، وهي الخدمة التي نستخدمها لاكتشاف الأعطال وإصلاحها، ويُحفظ التقرير في الاتحاد الأوروبي. لا يضع التطبيق فيه أسماء أو مبالغ أو ملاحظات. إذا لم يكن هناك إنترنت، ينتظر التقرير على موبايلك حتى يُرسل، و«حذف الحساب» يمسح التقارير المنتظرة.',
              'في التقرير ما يساعدنا على إصلاح العطل: الخطأ ومكانه في الكود، وإصدار التطبيق وآخر تحديث وصل إليه، ونوع الموبايل وإصدار أندرويد واللغة، والذاكرة ومساحة التخزين، ونوع الاتصال بالإنترنت، وسجل قصير لما حدث قبل الخطأ، مثل فتح التطبيق أو اتصاله بالإنترنت. لا يسجّل التطبيق ما تضغط عليه.',
              'إذا كان العطل في جزء أندرويد من التطبيق، تكتب مكتبة Sentry التقرير بنفسها، وتضيف إليه تفاصيل تقنية أخرى عن الموبايل والتطبيق، مثل حالة البطارية والمنطقة الزمنية.',
              'عند فتح التطبيق، أو الرجوع إليه بعد 30 ثانية أو أكثر، يرسل إلى Sentry أيضًا إصدار التطبيق ورمزًا يمثّل موبايلك، ثم مدة الاستخدام وهل انتهى بعطل، لنعرف عدد الأجهزة التي تعمل على كل إصدار وكم منها تعطّل فيه التطبيق. الرمز بصمة أحادية الاتجاه (SHA-256) من معرّف أندرويد (Android ID)، فلا يُرسل المعرّف نفسه. يبقى الرمز كما هو إذا حذفت التطبيق ونزّلته من جديد أو استخدمت «حذف الحساب»، ويتغير بعد إعادة ضبط المصنع. لا نربطه باسمك ولا بدفترك، وهو موجود أيضًا في كل تقرير عطل.',
              'يسأل التطبيق خدمة Expo عن التحديثات وخدمة GitHub عن الإصدارات الجديدة، ويرسل إلى Expo رقمًا عشوائيًا يخص هذا التثبيت، لا يخصك أنت.',
              'مثل أي موقع تزوره، ترى هذه الخدمات عنوان الإنترنت (IP) الخاص بك عند الاتصال بها. يحدث هذا سواء ربطت حساب Google أم لا، ولا يُرسل إليها أي شيء من دفترك.',
            ],
          },
        ],
      },
      {
        heading: 'الاحتفاظ بالبيانات وحذفها',
        blocks: [
          {
            kind: 'list',
            items: [
              'على الموبايل: يبقى دفترك حتى تمسحه. عند حذف شخص أو مناسبة أو معاملة، يُمسح من الموبايل ولا يدخل في النسخ الاحتياطية الجديدة. إذا حذفت شخصًا واحتفظت بمعاملاته، يبقى اسمه فقط مع هذه المعاملات. لمسح كل شيء من الموبايل، استخدم «حذف الحساب» الموضح أدناه، أو احذف التطبيق، أو افتح إعدادات أندرويد > التطبيقات > نُقْطَة > مساحة التخزين > محو مساحة التخزين (قد تختلف الأسماء حسب الموبايل).',
              'تسجيل الخروج: من الإعدادات > الحساب > «تسجيل الخروج». يطلب التطبيق من Google إلغاء وصوله إلى Drive، ويزيل بيانات حسابك من التطبيق. يبقى دفترك على الموبايل، وتبقى نسخك في Drive.',
              'حذف الحساب: اضغط «حذف الحساب» في آخر الإعدادات، ثم اضغط مطولًا على «احذف حسابي» لمدة ثانيتين. إن كنت مسجلًا بحساب Google، يحذف التطبيق مجلد «Nuqta» ونسخك فيه من Drive نهائيًا، ويطلب من Google إلغاء وصوله. ثم يمسح دفترك وكل بيانات التطبيق من الموبايل، ما عدا اختيارك للغة والمظهر. أما الملفات التي صدّرتها فتبقى حيث حفظتها، وحذفها بيدك. لا يمكن التراجع عن الحذف.',
              'النسخ الأقدم: يحتفظ التطبيق بآخر 3 نسخ في Drive، فقد تبقى فيها بيانات حذفتها حتى تحل محلها نسخ أحدث. لإزالتها فورًا، احذف نسخ نُقْطَة من Drive كما في الخطوة التالية.',
              'النسخ في Drive: «حذف الحساب» يحذفها لك. ولحذفها بنفسك مع الإبقاء على حسابك، احذف مجلد «Nuqta» من Google Drive ثم أفرغ سلة المهملات. تخضع البيانات المحذوفة من Drive لمواعيد الحذف لدى Google.',
              'يمكنك إلغاء وصول التطبيق في أي وقت من حساب Google عبر [myaccount.google.com/permissions](https://myaccount.google.com/permissions).',
            ],
          },
          {
            kind: 'p',
            text: 'بما أن بيانات دفترك لا تصل إلينا، لا نستطيع حذفها أو استرجاعها نيابة عنك، فهذه الخطوات بيدك. إن احتجت مساعدة، راسلنا.',
          },
        ],
      },
      {
        heading: 'الحماية',
        blocks: [
          {
            kind: 'p',
            text: 'يحفظ التطبيق بياناتك في مساحته الخاصة على الموبايل، ولا تستطيع التطبيقات الأخرى الوصول إليها، وتحميها حماية التخزين في أندرويد وقفل الشاشة. كل ما يُرسل إلى Google ينتقل عبر HTTPS.',
          },
        ],
      },
      {
        heading: 'الأطفال',
        blocks: [
          {
            kind: 'p',
            text: 'نُقْطَة تطبيق عام لتسجيل النقوط، ولا يستهدف الأطفال. التطبيق لا يرسل إلينا دفتر مستخدمه، ولا اسمه إلا مكتوبًا في رسالة تواصل يرسلها المستخدم بنفسه، ولا نجمع عمدًا أي بيانات تعرّف بطفل.',
          },
        ],
      },
      {
        heading: 'تغييرات على هذه السياسة',
        blocks: [
          {
            kind: 'p',
            text: 'إذا غيّرنا طريقة تعامل التطبيق مع البيانات، سنحدّث هذه الصفحة وتاريخ سريانها قبل إصدار النسخة الجديدة. وإذا شمل التغيير بيانات Google الخاصة بك، سنطلب موافقتك داخل التطبيق قبل تطبيقه.',
          },
        ],
      },
      {
        heading: 'رسائل التواصل',
        blocks: [
          {
            kind: 'p',
            text: 'صفحة التواصل في التطبيق لا ترسل شيئًا بنفسها: تفتح تطبيق البريد على موبايلك برسالة موجهة إلى baha2.youssef@gmail.com. لا تُرسل الرسالة إلا إذا أرسلتها أنت من تطبيق البريد، وعندها يصلنا عنوان بريدك، والاسم المكتوب في الرسالة (يملؤه التطبيق من دفترك أو حساب Google، ويمكنك تغييره أو مسحه)، وما كتبته، وأي صور أرفقتها كما اخترتها، بما في ملفاتها من تفاصيل مثل تاريخ التصوير، وإصدار التطبيق، ورقم التحديث السريع الذي يعمل به، وأول 8 خانات من معرّفه، وإصدار أندرويد على موبايلك. ما عدا التفاصيل المخفية داخل ملفات الصور، كل ذلك مكتوب في الرسالة أو مرفق بها، فتراه قبل أن ترسلها. نستخدم هذه الرسائل للرد عليك فقط، ولا نشاركها مع أحد، ويمكنك أن تطلب منا حذفها.',
          },
        ],
      },
      {
        heading: 'التواصل',
        blocks: [
          {
            kind: 'p',
            text: 'Bahaa Youssof\nالبريد الإلكتروني: [baha2.youssef@gmail.com](mailto:baha2.youssef@gmail.com)\nالموقع: [bahaa.qzz.io/nuqta](https://bahaa.qzz.io/nuqta/)',
          },
        ],
      },
    ],
  },
  en: {
    title: 'Nuqta Privacy Policy',
    effective: 'Effective date: 2 January 2027',
    intro: [
      {
        kind: 'p',
        text: 'This privacy policy explains how the Nuqta app (نُقْطَة, Android package com.nuqta.app), made by Bahaa Youssof ("we"), handles your information. Nuqta is a notebook for gift money: who gave you how much at your occasions, and how much you gave at theirs.',
      },
    ],
    sections: [
      {
        heading: 'In short',
        blocks: [
          {
            kind: 'list',
            items: [
              "Your notebook is kept on your phone. We don't run any servers, and we never receive your notebook or your Google account data. Only three things can reach us: a message you choose to send from the app's contact page, a short technical report when the app hits an error, and a signal when the app opens with its version and a code that stands for your phone, so we know how many phones use it.",
              'If you link Google Drive, the app saves copies of your notebook in a folder named "Nuqta" in your own Google Drive. You can see the folder in Drive, and the app writes nowhere else in your Drive. We can\'t see it.',
              'Nuqta has no ads and doesn\'t track what you do in the app. What it sends about errors and updates is described under "Crash reports and updates".',
              'You can delete your account and all your data at any time with Delete account at the bottom of Settings.',
            ],
          },
        ],
      },
      {
        heading: 'What the app keeps on your phone',
        blocks: [
          {
            kind: 'list',
            items: [
              'People you add: name, and the phone number, relationship and notes if you enter them.',
              'Occasions: title, date and notes.',
              'Transactions: the person, the occasion, whether money came in or went out, the amount, the date and a note.',
              'Your settings: the name the app greets you with, currency, language and appearance.',
              "If you link Google: the account's email address, name, profile photo link, and when the last backup was made.",
              "A random ID created for this install, used to tell apart backups that come from different devices. It isn't linked to your identity or to your phone's hardware.",
            ],
          },
          {
            kind: 'p',
            text: "This data stays on the phone. The app excludes its notebook from Android's automatic backup and from phone-to-phone transfer, so it leaves the phone in two ways only, both up to you: Nuqta's own Google Drive backup, if you turn it on, and a file you save or send yourself.",
          },
          {
            kind: 'p',
            text: "Nuqta doesn't read your contacts, location, photos, camera, microphone or other apps' data, except photos you choose to attach to a support message. The only phone numbers it holds are the ones you type in. When you tap Call on a person, the app opens your phone's dialer with that number; it doesn't place the call itself.",
          },
        ],
      },
      {
        heading: 'Google Drive backup (optional)',
        blocks: [
          {
            kind: 'p',
            text: 'You can use Nuqta without linking any account. If you choose to link your Google account, Google shows you what the app is asking for:',
          },
          {
            kind: 'table',
            headers: ['Permission (scope)', 'Why Nuqta asks for it'],
            rows: [
              [
                'drive.file',
                'To create the "Nuqta" folder in your Drive and save, list, restore and delete Nuqta\'s backup files in it. Nuqta reaches only the files it created itself, and can\'t see or change any other file in your Drive.',
              ],
              ['userinfo.email', 'To show which Google account your backups go to.'],
              [
                'userinfo.profile',
                'To show your Google name and photo on the Account and Home screens.',
              ],
            ],
          },
          {
            kind: 'list',
            items: [
              "Each backup is a full copy of your notebook (the data listed above), with a few details Drive stores alongside the file: the app version, the backup format version, when it was made, the install's random ID, and the number of people, occasions and transactions.",
              'The app backs up when you tap "Back up your data", and automatically when you leave the app if something changed (at most once every 15 minutes). It keeps the 3 newest backups and deletes older ones.',
              "Backups travel over encrypted HTTPS connections directly between your phone and Google, and Google stores them under its own privacy and security practices. Nuqta doesn't add its own encryption to backups, so anyone who gets into your Google account could read them. Protect your account with a strong password and 2-Step Verification.",
              "The access Google grants is held only in the app's memory while needed and isn't saved by the app. Your name, email and photo link are saved on the phone only to show them in the app.",
              "Nobody else gets this data. It isn't sent to us, sold, used for advertising or for credit decisions, or read by any person.",
            ],
          },
          {
            kind: 'p',
            text: "Google user data: Nuqta's use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.",
          },
        ],
      },
      {
        heading: 'Sharing',
        blocks: [
          {
            kind: 'p',
            text: "Your notebook data never reaches us, and we don't sell, rent or transfer any data to anyone, support messages included. The app talks to Google only after you link your account, to run the backup you asked for and to show your account's name and photo. It talks to Sentry, Expo and GitHub only for errors, updates and counting phones, as described in the next section.",
          },
          {
            kind: 'p',
            text: 'When you use "Export to a sheet", the app makes an Excel file on your phone with your people and their phone numbers, transactions, occasions and notes, and saves it in the folder you pick. The file has no password, so anyone who can open it can read it. If you press Share, it goes to the app you choose, under that app\'s own privacy policy. We never receive this file.',
          },
        ],
      },
      {
        heading: 'Crash reports and updates',
        blocks: [
          {
            kind: 'list',
            items: [
              'If the app stops or hits an unexpected error, it sends a technical report to Sentry, the service we use to find and fix faults. The report is stored in the EU. The app does not put names, amounts or notes in it. With no internet, the report waits on your phone until it can be sent, and Delete account erases the ones still waiting.',
              "The report holds what helps us fix the fault: the error and its place in the code, the app version and the last update it got, the type of phone, the Android version and the language, memory and storage, the type of internet connection, and a short record of what happened before the error, such as the app opening or going online. The app doesn't record what you tap.",
              'If the fault is in the Android part of the app, the Sentry library writes the report itself and adds other technical details about the phone and the app, such as the state of the battery and the time zone.',
              "When the app opens, or you return to it after 30 seconds or more, it also sends Sentry the app version and a code that stands for your phone, then how long you used it and whether that ended in a crash, so we know how many phones run each version and on how many of them it crashed. The code is a one-way fingerprint (SHA-256) of your Android ID, so the ID itself isn't sent. It stays the same if you uninstall and reinstall Nuqta or use Delete account, and changes after a factory reset. We don't link it to your name or your notebook, and it is also in every crash report.",
              'The app asks Expo for updates and GitHub for new versions. Expo gets a random number that stands for this install, not for you.',
              'Like any website you visit, these services see your IP address when the app connects to them. This happens whether or not you link a Google account, and nothing from your notebook is sent to them.',
            ],
          },
        ],
      },
      {
        heading: 'Keeping and deleting your data',
        blocks: [
          {
            kind: 'list',
            items: [
              "On your phone: your notebook stays until you erase it. When you delete a person, occasion or transaction, it's removed from the phone and left out of new backups. If you delete a person but keep their transactions, only that person's name stays with those transactions. To erase everything from the phone, use Delete account, described below, or uninstall Nuqta, or open Android Settings > Apps > Nuqta > Storage > Clear storage (names vary by phone).",
              'Signing out: in Nuqta, open Settings > Account > Sign out. The app asks Google to end its access to your Drive and removes your account details from the app. Your notebook stays on the phone and your backups stay in Drive.',
              'Deleting your account: in Nuqta, tap Delete account at the bottom of Settings, then hold "Delete account" for 2 seconds. If you\'re signed in with Google, the app permanently deletes the "Nuqta" folder and your backups in it from Drive, and asks Google to end its access. It then erases your notebook and all app data from the phone, except your language and appearance choices. Files you exported stay where you saved them, and deleting those is up to you. This can\'t be undone.',
              "Older backups: the app keeps the 3 newest backups in Drive, so data you deleted can stay in them until newer backups replace them. To remove it right away, delete Nuqta's backups from Drive as described next.",
              'Backups in Drive: Delete account removes them for you. To remove them yourself and keep your account, delete the "Nuqta" folder from Google Drive, then empty the bin. Data deleted from Drive follows Google\'s own deletion timeline.',
              "You can remove the app's access at any time from your Google account at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).",
            ],
          },
          {
            kind: 'p',
            text: "Because your notebook data never reaches us, we can't delete or recover it for you; these steps are in your hands. If you need help, write to us.",
          },
        ],
      },
      {
        heading: 'Security',
        blocks: [
          {
            kind: 'p',
            text: "The app keeps your data in its private storage on the phone, which other apps can't access, protected by Android's storage protection and your screen lock. Everything sent to Google travels over HTTPS.",
          },
        ],
      },
      {
        heading: 'Children',
        blocks: [
          {
            kind: 'p',
            text: "Nuqta is a general app for recording gift money and isn't directed at children. The app never sends us its user's notebook, and sends their name only inside a support message that the user sends themselves. We don't knowingly collect anything that identifies a child.",
          },
        ],
      },
      {
        heading: 'Changes to this policy',
        blocks: [
          {
            kind: 'p',
            text: "If we change how the app handles data, we'll update this page and its effective date before the new version is released. If the change affects your Google data, we'll ask for your agreement in the app before it applies.",
          },
        ],
      },
      {
        heading: 'Support messages',
        blocks: [
          {
            kind: 'p',
            text: "The app's contact page doesn't send anything itself. It opens your phone's email app with a message addressed to baha2.youssef@gmail.com. The message goes only if you send it from your email app, and then we receive your email address, the name in the message (the app fills it in from your notebook or Google account, and you can change or clear it), what you wrote, any photos you attached as you picked them, with the details their files hold, such as the date they were taken, the app's version, the number of the quick update it runs and the first 8 characters of its id, and your phone's Android version. Apart from the details hidden inside photo files, all of it is written in the message or attached to it, so you see it before you send. We use these messages only to reply to you, we don't share them, and you can ask us to delete them.",
          },
        ],
      },
      {
        heading: 'Contact',
        blocks: [
          {
            kind: 'p',
            text: 'Bahaa Youssof\nEmail: [baha2.youssef@gmail.com](mailto:baha2.youssef@gmail.com)\nWebsite: [bahaa.qzz.io/nuqta](https://bahaa.qzz.io/nuqta/)',
          },
        ],
      },
    ],
  },
};
