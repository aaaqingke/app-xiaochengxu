export interface UploadOptions {
  /** 期望宽高比，仅用于上传成功后的提示，不阻塞上传 */
  aspect?: number;
  /** 最大体积，默认 2MB */
  maxMB?: number;
}

/**
 * 选图 → 立即上传 → 返回 fileID
 * 注意：不要在选图后插入任何可能不回调的异步步骤，否则会表现为「点了没反应」
 */
export function chooseAndUpload(folder: string, options: UploadOptions = {}): Promise<string> {
  const maxMB = options.maxMB || 2;

  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: (res: any) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file || !file.tempFilePath) {
          wx.showToast({ title: '没有拿到图片', icon: 'none' });
          reject(new Error('未获取到图片文件'));
          return;
        }
        if (file.size && file.size > maxMB * 1024 * 1024) {
          wx.showModal({ title: '图片太大', content: '请选择 ' + maxMB + 'MB 以内的图片', showCancel: false });
          reject(new Error('图片超过 ' + maxMB + 'MB'));
          return;
        }

        const match = String(file.tempFilePath).match(/\.[a-zA-Z0-9]+$/);
        const ext = match ? match[0] : '.jpg';
        const cloudPath = folder + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + ext;

        wx.showLoading({ title: '上传中', mask: true });

        wx.cloud.uploadFile({
          cloudPath,
          filePath: file.tempFilePath,
          success: (r: any) => {
            wx.hideLoading();
            if (!r || !r.fileID) {
              reject(new Error('上传未返回文件地址'));
              return;
            }

            // 比例检查只做提示，失败也不影响结果
            const expected = options.aspect;
            if (expected) {
              wx.getImageInfo({
                src: file.tempFilePath,
                success: (info: any) => {
                  const ratio = info.width / info.height;
                  if (Math.abs(ratio - expected) / expected > 0.2) {
                    wx.showToast({
                      title: '图片比例偏大，可能被裁切',
                      icon: 'none',
                      duration: 2000,
                    });
                  }
                },
              });
            }

            resolve(r.fileID);
          },
          fail: (e: any) => {
            wx.hideLoading();
            console.error('[upload] cloud.uploadFile failed', e);
            reject(new Error('上传失败：' + ((e && e.errMsg) || '未知错误')));
          },
        });
      },
      fail: (e: any) => {
        const msg = (e && e.errMsg) || '';
        console.error('[chooseMedia] failed', e);
        if (msg.indexOf('cancel') >= 0 || msg.indexOf('取消') >= 0) {
          reject(new Error('已取消'));
        } else {
          reject(new Error('打开相册失败：' + msg));
        }
      },
    });
  });
}
