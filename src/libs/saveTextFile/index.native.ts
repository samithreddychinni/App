import RNFS from 'react-native-fs';
import Share from 'react-native-share';

import CONST from '@src/CONST';

import type SaveTextFile from './types';

const saveTextFile: SaveTextFile = async ({fileName, content}) => {
    const path = `${RNFS.CachesDirectoryPath}/${fileName}`;
    try {
        await RNFS.writeFile(path, content, 'utf8');
        await Share.open({
            url: `file://${path}`,
            // Without a type Android sends */* for unknown extensions like .aba, which the Share intent handler rejects.
            type: CONST.SHARE_FILE_MIMETYPE.TEXT,
            failOnCancel: false,
        });
    } finally {
        await RNFS.unlink(path).catch(() => {
            // A leftover cache file is harmless because the operating system can reclaim it.
        });
    }
};

export default saveTextFile;
