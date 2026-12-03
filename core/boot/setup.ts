import path from 'node:path';
import fs from 'node:fs';

import fatalError from '@lib/fatalError';
import { txEnv } from '@core/globalData';
import ConfigStore from '@modules/ConfigStore';
import { chalkInversePad } from '@lib/misc';


/**
 * Ensure the profile subfolders exist
 */
export const ensureProfileStructure = (profilePath: string = txEnv.profilePath) => {
    const dataPath = path.join(profilePath, 'data');
    if (!fs.existsSync(dataPath)) {
        fs.mkdirSync(dataPath, { recursive: true });
    }

    const logsPath = path.join(profilePath, 'logs');
    if (!fs.existsSync(logsPath)) {
        fs.mkdirSync(logsPath, { recursive: true });
    }
}


/**
 * Setup the profile folder structure
 */
export const setupProfile = (
    profilePath: string = txEnv.profilePath,
    profileName: string = txEnv.profileName,
    createBat: boolean = true,
) => {
    //Create new profile folder
    try {
        fs.mkdirSync(profilePath, { recursive: true });
        const configPath = path.join(profilePath, 'config.json');
        if (!fs.existsSync(configPath)) {
            const configStructure = ConfigStore.getEmptyConfigFile();
            fs.writeFileSync(
                configPath,
                JSON.stringify(configStructure, null, 2)
            );
        }
        ensureProfileStructure(profilePath);
    } catch (error) {
        fatalError.Boot(4, [
            'Failed to set up data folder structure.',
            ['Path', profilePath],
        ], error);
    }
    console.log(`Server data will be saved in ${chalkInversePad(profilePath)}`);

    //Saving start.bat (yes, I also wish this didn't exist)
    if (createBat && txEnv.isWindows && profileName !== 'default') {
        const batFilename = `start_${txEnv.fxsVersion}_${profileName}.bat`;
        try {
            const fxsPath = path.join(txEnv.fxsPath, 'FXServer.exe');
            const batLines = [
                //TODO: add note to not add any server convars in here
                `@echo off`,
                `"${fxsPath}" +set serverProfile "${profileName}"`,
                `pause`
            ];
            const batFolder = path.resolve(txEnv.fxsPath, '..');
            const batPath = path.join(batFolder, batFilename);
            fs.writeFileSync(batPath, batLines.join('\r\n'));
            console.ok(`You can use ${chalkInversePad(batPath)} to start this profile.`);
        } catch (error) {
            console.warn(`Failed to create '${batFilename}' with error:`);
            console.dir(error);
        }
    }
};
